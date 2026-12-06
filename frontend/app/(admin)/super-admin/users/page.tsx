"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Users, Search, CheckCircle, Trash2, Plus, Save, UserCog } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Types derived from backend/admin/schema.py (AdminUserRead, etc.)     */
/* ------------------------------------------------------------------ */

interface AdminUserRoleInfo {
  role_id: string;
  role_name: string;
  store_id: string | null;
  store_name: string | null;
  assigned_by: string | null;
  created_at: string | null;
}

interface AdminUserRead {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  status: string;
  roles: AdminUserRoleInfo[];
  created_at: string | null;
  updated_at: string | null;
}

interface RoleRead {
  id: string;
  name: string;
  description: string | null;
}

interface StoreRead {
  id: string;
  name: string;
  slug: string;
  status: string;
}

interface PaginationMeta {
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

interface PaginatedUsers {
  data: AdminUserRead[];
  meta: PaginationMeta;
}

/* Roles that are store-scoped (require a store_id to be meaningful). */
const STORE_SCOPED_ROLES = new Set([
  "store_manager",
  "store_admin",
  "inventory_manager",
  "order_manager",
  "support_agent",
]);

/* Status badges ----------------------------------------------------- */

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-500/10 text-green-700 dark:bg-green-500/20 dark:text-green-300",
  inactive: "bg-gray-500/10 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300",
  suspended: "bg-red-500/10 text-red-700 dark:bg-red-500/20 dark:text-red-300",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
        STATUS_STYLES[status] ?? STATUS_STYLES.inactive
      }`}
    >
      <span className="capitalize">{status}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Main page                                                           */
/* ------------------------------------------------------------------ */

export default function SuperAdminUsersPage() {
  const router = useRouter();
  const { user: authUser } = useAuth();

  const [users, setUsers] = useState<AdminUserRead[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [page, setPage] = useState(1);

  const [roles, setRoles] = useState<RoleRead[]>([]);
  const [stores, setStores] = useState<StoreRead[]>([]);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserRead | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [assignRoleId, setAssignRoleId] = useState<string>("");
  const [assignStoreId, setAssignStoreId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const [confirm, setConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  /* ------------------------------- */
  /* Data loading helpers            */
  /* ------------------------------- */

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        per_page: "20",
        format: "v2",
      });
      if (search) params.append("search", search);
      if (roleFilter) params.append("role", roleFilter);
      if (statusFilter) params.append("status", statusFilter);
      const data = await apiFetch<PaginatedUsers>(`/admin/users?${params.toString()}`);
      setUsers(data.data);
      setPagination(data.meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  const loadRolesAndStores = async () => {
    try {
      const [rolesData, storesData] = await Promise.all([
        apiFetch<RoleRead[]>("/admin/roles"),
        apiFetch<StoreRead[]>("/stores"),
      ]);
      setRoles(rolesData);
      setStores(storesData);
    } catch {
      /* Non-fatal: filters/details simply render without role/store options. */
    }
  };

  useEffect(() => {
    loadRolesAndStores();
  }, []);

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(() => setSuccess(null), 3000);
    return () => clearTimeout(timer);
  }, [success]);

  /* ------------------------------- */
  /* User detail fetching            */
  /* ------------------------------- */

  const openUserDetails = async (userId: string) => {
    setSelectedUserId(userId);
    setSelectedUser(null);
    setDetailLoading(true);
    try {
      const data = await apiFetch<AdminUserRead>(`/admin/users/${userId}`);
      setSelectedUser(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load user details");
      setSelectedUserId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshAll = async () => {
    await loadUsers();
    if (selectedUserId) {
      try {
        const data = await apiFetch<AdminUserRead>(`/admin/users/${selectedUserId}`);
        setSelectedUser(data);
      } catch {
        // Ignore detail refresh failures
      }
    }
  };

  const closeDetails = () => {
    setSelectedUserId(null);
    setSelectedUser(null);
  };

  /* ------------------------------- */
  /* Mutations                       */
  /* ------------------------------- */

  const changeStatus = async (user: AdminUserRead, newStatus: string) => {
    if (authUser?.id === user.id) {
      setSuccess("");
      setError("You cannot change your own account status.");
      return;
    }
    setConfirm({
      title: `Set status to "${newStatus}"?`,
      message: `This will change the account status for ${user.full_name || user.email}.`,
      confirmLabel: "Confirm",
      onConfirm: async () => {
        setSubmitting(true);
        try {
          await apiFetch(`/admin/users/${user.id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: newStatus }),
          });
          setSuccess(`Status changed to "${newStatus}".`);
          await refreshAll();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to update status");
        } finally {
          setSubmitting(false);
        }
      },
    });
  };

  const assignRole = async () => {
    if (!selectedUser || !assignRoleId) return;
    const roleName = roles.find((r) => r.id === assignRoleId)?.name ?? assignRoleId;
    const storeId = STORE_SCOPED_ROLES.has(roleName) ? assignStoreId : "";
    setConfirm({
      title: `Assign "${roleName}" role?`,
      message: `Grant "${roleName}"${storeId ? ` for store "${stores.find((s) => s.id === storeId)?.name ?? storeId}"` : ""} to ${
        selectedUser.full_name || selectedUser.email
      }.`,
      confirmLabel: "Assign",
      onConfirm: async () => {
        setSubmitting(true);
        try {
          await apiFetch(`/admin/users/${selectedUser.id}/roles`, {
            method: "POST",
            body: JSON.stringify({
              role_id: assignRoleId,
              ...(storeId ? { store_id: storeId } : {}),
            }),
          });
          setSuccess(`Role "${roleName}" assigned.`);
          setAssignRoleId("");
          setAssignStoreId("");
          await refreshAll();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to assign role");
        } finally {
          setSubmitting(false);
        }
      },
    });
  };

  const removeRole = async (role: AdminUserRoleInfo) => {
    if (!selectedUser) return;
    if (authUser?.id === selectedUser.id) {
      setSuccess("");
      setError("You cannot remove roles from your own account.");
      return;
    }
    setConfirm({
      title: `Remove "${role.role_name}" role?`,
      message: `This removes "${role.role_name}"${
        role.store_id ? ` (store: ${role.store_name ?? role.store_id})` : ""
      } from ${selectedUser.full_name || selectedUser.email}.`,
      confirmLabel: "Remove",
      onConfirm: async () => {
        setSubmitting(true);
        try {
          await apiFetch(`/admin/users/${selectedUser.id}/roles`, {
            method: "DELETE",
            body: JSON.stringify({
              role_id: role.role_id,
              ...(role.store_id ? { store_id: role.store_id } : {}),
            }),
          });
          setSuccess(`Role "${role.role_name}" removed.`);
          await refreshAll();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to remove role");
        } finally {
          setSubmitting(false);
        }
      },
    });
  };

  const runConfirm = async () => {
    if (!confirm) return;
    const pending = confirm;
    setConfirm(null);
    await pending.onConfirm();
  };

  /* ------------------------------- */
  /* Render                          */
  /* ------------------------------- */

  if (loading && users.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingState label="Loading users..." fullscreen={false} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Users Management</h2>
        <p className="text-muted-foreground">
          View users, assign roles, and manage account status.
        </p>
      </div>

      {success && (
        <div className="rounded-md bg-green-50 border border-green-200 p-3 text-sm text-green-700 flex items-center gap-2">
          <CheckCircle className="h-4 w-4" />
          {success}
        </div>
      )}

      {/* Search / filters */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="block text-sm font-medium mb-1">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Name or email..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>
          <div className="sm:w-48">
            <label className="block text-sm font-medium mb-1">Role</label>
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">All roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
          </div>
          <div className="sm:w-48">
            <label className="block text-sm font-medium mb-1">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full px-3 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <ErrorState title="Failed to load users" message={error} onRetry={() => loadUsers()} />
      )}

      {/* Users table */}
      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Name</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Email</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Roles</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Registered</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.length > 0 ? (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-accent/50">
                    <td className="px-4 py-3 text-sm font-medium">
                      {u.full_name || "—"}
                      {authUser?.id === u.id && (
                        <span className="ml-2 text-xs text-muted-foreground">(you)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">{u.email}</td>
                    <td className="px-4 py-3 text-sm">
                      {u.roles.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => (
                            <span
                              key={`${r.role_id}-${r.store_id ?? "global"}`}
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                                r.store_id
                                  ? "bg-blue-500/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                                  : "bg-gray-500/10 text-gray-700 dark:bg-gray-500/20 dark:text-gray-300"
                              }`}
                            >
                              {r.role_name}
                              {r.store_name ? ` · ${r.store_name}` : ""}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">No roles</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">
                      {u.created_at ? new Date(u.created_at).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openUserDetails(u.id)}
                        className="text-primary hover:underline text-sm inline-flex items-center gap-1"
                      >
                        <UserCog className="h-4 w-4" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    <EmptyState
                      icon={<Users className="h-7 w-7" />}
                      title="No users found"
                      description="No users match the current filters."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pagination && pagination.total_pages > 1 && (
          <div className="flex items-center justify-between px-4 py-4 border-t border-border">
            <span className="text-sm text-muted-foreground">
              Page {pagination.page} of {pagination.total_pages} ({pagination.total} total)
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={!pagination.has_prev}
                className="px-4 py-1 text-sm rounded-md border border-input bg-background hover:bg-accent disabled:opacity-50"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={!pagination.has_next}
                className="px-4 py-1 text-sm rounded-md border border-input bg-background hover:bg-accent disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ---------------------------- */}
      {/* User details dialog           */}
      {/* ---------------------------- */}
      <Dialog open={selectedUserId !== null} onOpenChange={(open) => !open && closeDetails()}>
        <DialogHeader>
          <DialogTitle>User Details</DialogTitle>
          <DialogDescription>
            {selectedUser ? selectedUser.full_name || selectedUser.email : "Loading..."}
          </DialogDescription>
        </DialogHeader>
        <DialogContent>
          {detailLoading && (
            <div className="py-10">
              <LoadingState label="Loading user..." fullscreen={false} />
            </div>
          )}

          {!detailLoading && selectedUser && (
            <div className="space-y-5">
              {/* Basic info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Email</p>
                  <p className="text-sm font-medium break-all">{selectedUser.email}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Full name</p>
                  <p className="text-sm font-medium">{selectedUser.full_name || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Phone</p>
                  <p className="text-sm font-medium">{selectedUser.phone || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <div className="mt-1">
                    <StatusBadge status={selectedUser.status} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">User ID</p>
                  <p className="text-xs font-mono break-all">{selectedUser.id}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Registered</p>
                  <p className="text-sm">
                    {selectedUser.created_at ? new Date(selectedUser.created_at).toLocaleString() : "—"}
                  </p>
                </div>
              </div>

              {/* Account status controls */}
              <div>
                <p className="text-sm font-medium mb-2">Account status</p>
                {authUser?.id === selectedUser.id ? (
                  <p className="text-xs text-muted-foreground">
                    You cannot change your own account status.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(["active", "inactive", "suspended"] as const)
                      .filter((s) => s !== selectedUser.status)
                      .map((s) => (
                        <button
                          key={s}
                          onClick={() => changeStatus(selectedUser, s)}
                          className={`px-3 py-1.5 rounded-md text-sm border ${
                            s === "active"
                              ? "border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                              : s === "suspended"
                                ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                                : "border-border bg-background hover:bg-accent"
                          }`}
                        >
                          Set {s}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Current roles */}
              <div>
                <p className="text-sm font-medium mb-2">Assigned roles</p>
                {selectedUser.roles.length > 0 ? (
                  <div className="space-y-2">
                    {selectedUser.roles.map((r) => (
                      <div
                        key={`${r.role_id}-${r.store_id ?? "global"}`}
                        className="flex items-center justify-between rounded-md border border-border px-3 py-2"
                      >
                        <div>
                          <span className="text-sm font-medium">{r.role_name}</span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            {r.store_id
                              ? `store: ${r.store_name ?? r.store_id}`
                              : "global scope"}
                          </span>
                        </div>
                        {authUser?.id === selectedUser.id ? (
                          <span className="text-xs text-muted-foreground">self</span>
                        ) : (
                          <button
                            onClick={() => removeRole(r)}
                            className="text-red-600 hover:underline text-xs inline-flex items-center gap-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No roles assigned.</p>
                )}
              </div>

              {/* Assign role */}
              {authUser?.id !== selectedUser.id && (
                <div>
                  <p className="text-sm font-medium mb-2">Assign a role</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      value={assignRoleId}
                      onChange={(e) => setAssignRoleId(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">Select role...</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={assignStoreId}
                      onChange={(e) => setAssignStoreId(e.target.value)}
                      disabled={
                        !assignRoleId ||
                        !STORE_SCOPED_ROLES.has(
                          roles.find((r) => r.id === assignRoleId)?.name ?? ""
                        )
                      }
                      className="flex-1 px-3 py-2 rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
                    >
                      <option value="">Global (no store)</option>
                      {stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={assignRole}
                      disabled={!assignRoleId || submitting}
                      className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-2 justify-center"
                    >
                      <Plus className="h-4 w-4" />
                      Assign
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Store-scoped roles require a store selection. Roles such as
                    super_admin and admin are global.
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
        <DialogFooter>
          <DialogClose onOpenChange={closeDetails} />
        </DialogFooter>
      </Dialog>

      {/* ---------------------------- */}
      {/* Confirmation dialog          */}
      {/* ---------------------------- */}
      <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <DialogHeader>
          <DialogTitle>{confirm?.title ?? ""}</DialogTitle>
          <DialogDescription>{confirm?.message ?? ""}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <button
            onClick={() => setConfirm(null)}
            className="px-4 py-2 rounded-md border border-border hover:bg-muted"
          >
            Cancel
          </button>
          <button
            onClick={runConfirm}
            disabled={submitting}
            className="px-4 py-2 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-2"
          >
            <Save className="h-4 w-4" />
            {submitting ? "Working..." : confirm?.confirmLabel ?? "Confirm"}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}