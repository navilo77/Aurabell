import { FloorDetail, FloorRead } from "@/lib/types";
import { apiFetch, apiFetchOptional } from "@/lib/api";

/**
 * Fetch all active floors (public endpoint).
 */
export async function fetchFloors(): Promise<FloorRead[]> {
  const result = await apiFetchOptional<any>("/floors?is_active=true");
  if (!result) return [];
  return result.data ?? result ?? [];
}

/**
 * Fetch a single floor by slug with its active stores (public endpoint).
 */
export async function fetchFloorDetail(slug: string): Promise<FloorDetail | null> {
  return apiFetchOptional<FloorDetail>(`/floors/${slug}`);
}

/**
 * Fetch all floors including inactive (admin endpoint, super_admin only).
 */
export async function fetchAllFloorsAdmin(): Promise<FloorRead[]> {
  const result = await apiFetchOptional<any>("/admin/floors?format=v2");
  if (!result) return [];
  return result.data ?? result ?? [];
}

/**
 * Fetch a single floor by ID (admin endpoint, super_admin only).
 */
export async function fetchFloorAdmin(id: string): Promise<FloorRead | null> {
  return apiFetchOptional<FloorRead>(`/admin/floors/${id}`);
}

/**
 * Create a new floor (admin endpoint, super_admin only).
 */
export async function createFloor(data: {
  name: string;
  slug?: string;
  description?: string;
  sort_order?: number;
}): Promise<FloorRead> {
  return apiFetch<FloorRead>("/admin/floors", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/**
 * Update a floor (admin endpoint, super_admin only).
 */
export async function updateFloor(
  id: string,
  data: {
    name?: string;
    slug?: string;
    description?: string;
    sort_order?: number;
    is_active?: boolean;
  }
): Promise<FloorRead> {
  return apiFetch<FloorRead>(`/admin/floors/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}