"use client";

import { StoreRead } from "@/lib/types";
import { apiFetch, apiFetchOptional } from "@/lib/api";

export interface StoreConfig {
  id: string;
  slug: string;
  name: string;
  theme: "gadget" | "skin" | "generic";
  accentColor: string;
  accentColorHover: string;
  accentColorLight: string;
  tagline: string;
  description: string;
  logoUrl: string | null;
  primaryColor: string | null;
}

export interface BrandShopConfig {
  id: string;
  slug: string;
  name: string;
  theme: "gadget" | "skin" | "generic";
  accentColor: string;
  accentColorHover: string;
  accentColorLight: string;
  tagline: string;
  description: string;
  logoUrl: string | null;
  primaryColor: string | null;
}

export type StoreTheme = "gadget" | "skin" | "generic";

const BRAND_THEME_ACCENTS: Record<
  "gadget" | "skin" | "generic",
  { accentColor: string; accentColorHover: string; accentColorLight: string }
> = {
  gadget: {
    accentColor: "#0284c7",
    accentColorHover: "#0ea5e9",
    accentColorLight: "rgba(2, 132, 199, 0.1)",
  },
  skin: {
    accentColor: "#e11d48",
    accentColorHover: "#fda4af",
    accentColorLight: "rgba(225, 29, 72, 0.1)",
  },
  generic: {
    accentColor: "#d4af37",
    accentColorHover: "#ebdfad",
    accentColorLight: "rgba(212, 175, 55, 0.1)",
  },
};

function resolveStoreThemeFromData(store: StoreRead): "gadget" | "skin" | "generic" {
  const name = store.name.toLowerCase();
  if (name.includes("gadget") || name.includes("tech") || name.includes("electronics") || name.includes("phone") || name.includes("computer")) {
    return "gadget";
  }
  if (name.includes("skin") || name.includes("beauty") || name.includes("care") || name.includes("cosmetic")) {
    return "skin";
  }
  
  const color = (store.primary_color ?? "").toLowerCase();
  if (color.includes("cyan") || color.includes("blue") || color.includes("sky") || color.includes("teal")) {
    return "gadget";
  }
  if (color.includes("rose") || color.includes("pink") || color.includes("red") || color.includes("coral")) {
    return "skin";
  }
  
  return "generic";
}

/**
 * Build a StoreConfig from a StoreRead object.
 * This is the primary function for data-driven store configuration.
 * No hardcoded slug mappings — theme is derived from store data.
 */
export function buildStoreConfig(store: StoreRead) {
  const theme = resolveStoreThemeFromData(store);
  const accents = BRAND_THEME_ACCENTS[theme];

  return {
    id: store.id,
    slug: store.slug,
    name: store.name,
    theme,
    accentColor: store.primary_color ?? accents.accentColor,
    accentColorHover: accents.accentColorHover,
    accentColorLight: accents.accentColorLight,
    tagline: store.description ?? "Official Boutique",
    description: store.description ?? `Explore the official ${store.name} boutique on Aura Bell.`,
    logoUrl: store.logo_url,
    primaryColor: store.primary_color,
  };
}

/**
 * Get all active store configurations for directory pages.
 * No hardcoded slugs — completely data-driven from the store registry.
 */
export function getAllStoreConfigs(stores: StoreRead[]): StoreConfig[] {
  return stores
    .filter((store) => store.status === "active")
    .map((store) => {
      const theme = resolveStoreThemeFromData(store);
      const accents = BRAND_THEME_ACCENTS[theme];

      return {
        id: store.id,
        slug: store.slug,
        name: store.name,
        theme,
        accentColor: store.primary_color ?? accents.accentColor,
        accentColorHover: accents.accentColorHover,
        accentColorLight: accents.accentColorLight,
        tagline: store.description ?? `Official ${store.name} Boutique`,
        description: store.description ?? `Explore the official ${store.name} boutique on Aura Bell.`,
        logoUrl: store.logo_url,
        primaryColor: store.primary_color,
      };
    });
}

/**
 * Get a single store config by slug from the stores array.
 */
export function getStoreConfigBySlug(stores: StoreRead[], slug: string): StoreConfig | null {
  const store = stores.find((s) => s.slug === slug);
  if (!store) return null;
  return buildStoreConfig(store);
}

/**
 * Get a single store config by store ID from the stores array.
 */
export function getStoreConfigById(stores: StoreRead[], storeId: string): StoreConfig | null {
  const store = stores.find((s) => s.id === storeId);
  if (!store) return null;
  return buildStoreConfig(store);
}

/**
 * Get a single store config by slug from the stores array.
 * Alias for getStoreConfigBySlug for backward compatibility.
 */
export function getStoreConfig(stores: StoreRead[], slug: string): StoreConfig | null {
  return getStoreConfigBySlug(stores, slug);
}

/**
 * Get all brand shop configs for the /floors directory.
 * This is the registry-driven approach — new stores appear automatically.
 */
export function getBrandShopConfigs(stores: StoreRead[]) {
  return getAllStoreConfigs(stores);
}

/**
 * Get store theme from store data (for UI theming).
 */
export function getStoreThemeFromData(store: StoreRead): "gadget" | "skin" | "generic" {
  return resolveStoreThemeFromData(store);
}

/**
 * Get accent colors for a store based on its data.
 */
export function getStoreAccents(store: StoreRead) {
  const theme = resolveStoreThemeFromData(store);
  return BRAND_THEME_ACCENTS[theme];
}

export interface AssignableFloor {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
}

/**
 * Fetch floors available for store assignment.
 * Active floors are always included.
 * When `currentFloorId` is provided, that floor is retained even if inactive
 * (so existing inactive assignments remain visible/editable during reassignment).
 */
export async function fetchFloorsForAssignment(
  currentFloorId?: string | null
): Promise<AssignableFloor[]> {
  try {
    const result = await apiFetchOptional<any>("/admin/floors?format=v2");
    if (!result || !result.data) return [];
    return result.data
      .map((f: any) => ({
        id: f.id,
        name: f.name,
        slug: f.slug,
        is_active: f.is_active,
      }))
      .filter((f) => f.is_active || f.id === currentFloorId);
  } catch {
    return [];
  }
}

/**
 * Assign a floor to a store (super_admin only).
 */
export async function assignFloorToStore(storeId: string, floorId: string): Promise<StoreRead> {
  return apiFetch<StoreRead>(`/stores/${storeId}`, {
    method: "PUT",
    body: JSON.stringify({ floor_id: floorId }),
  });
}

/**
 * Unassign a floor from a store (set floor_id = null, super_admin only).
 */
export async function unassignFloorFromStore(storeId: string): Promise<StoreRead> {
  return apiFetch<StoreRead>(`/stores/${storeId}`, {
    method: "PUT",
    body: JSON.stringify({ floor_id: null }),
  });
}