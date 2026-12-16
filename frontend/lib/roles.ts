import { UserRole } from "@/lib/types";

export type Role = UserRole;

export const SHOP_ROLES: Role[] = ["customer"];

export const STORE_ADMIN_ROLES: Role[] = ["store_manager", "owner", "store_admin"];

export const SUPER_ADMIN_ROLES: Role[] = ["super_admin"];

export const STORE_ADMIN_ACCESS_ROLES: Role[] = [...STORE_ADMIN_ROLES, ...SUPER_ADMIN_ROLES];

export const ADMIN_ROLES: Role[] = ["admin", "owner"];

export function hasAnyRole(
  userRoles: UserRole[] | undefined,
  allowed: UserRole[]
): boolean {
  if (!userRoles || userRoles.length === 0) {
    return false;
  }
  return userRoles.some((role) => allowed.includes(role));
}
