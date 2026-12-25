import { useEffect, useSyncExternalStore } from "react";
import type { RouteId } from "./nav";
import { supabase } from "./supabase";

/**
 * Which Superhyre products the workspace has, and the pages each one owns.
 *
 * The database decides: `core.has_product(org, product)` answers `active`, `suspended`, `requested` or `none`
 * (a suspended workspace reads as suspended for everything it has). It is granted to `authenticated` and runs as
 * its definer, so the signed-in person asks it directly with the publishable key; it reads no more than the
 * `core.org_products` rows their own membership already lets them read.
 *
 * A page that belongs to a product is shown only while that product is `active`. While the answer is on its way the
 * pages wait on a loader and the sidebar keeps them out, so nothing flashes in and out.
 *
 * When the answer cannot be had at all (the request fails, or the project does not serve the `core` schema to the
 * browser), the workspace is treated as it was before products existed: everything shows, and the API stays the one
 * that refuses what the workspace may not do. Hiding every workspace's Sourcing and Outreach because a read failed
 * would take them from people who have them.
 */

export type Product = "sourcing" | "outreach";
export type ProductStatus = "active" | "suspended" | "requested" | "none";
/** `loading` until the database has answered; `unknown` when it could not be asked. */
export type ProductState = ProductStatus | "loading" | "unknown";
export type Products = Readonly<Record<Product, ProductState>>;

export const PRODUCTS: readonly Product[] = ["sourcing", "outreach"];

export const PRODUCT_LABEL: Readonly<Record<Product, string>> = { sourcing: "Sourcing", outreach: "Outreach" };

/** The pages that are a product's own. Everything else in the console belongs to every workspace. */
const PRODUCT_OF: Partial<Record<RouteId, Product>> = {
  "campaign-sourcing": "sourcing",
  calls: "outreach",
  "campaign-calls": "outreach",
};

export function productOf(route: RouteId): Product | null {
  return PRODUCT_OF[route] ?? null;
}

const STATUSES: readonly string[] = ["active", "suspended", "requested", "none"];

/** The function's answer, read strictly: anything else is not an answer. */
export function statusFrom(value: unknown): ProductStatus | "unknown" {
  return typeof value === "string" && STATUSES.includes(value) ? (value as ProductStatus) : "unknown";
}

/** Shown, kept out, or not known yet. `unknown` shows the page (see above); `loading` holds it. */
export function productOpen(state: ProductState): boolean | null {
  if (state === "loading") return null;
  return state === "active" || state === "unknown";
}

/** The routes to keep out of the sidebar and quick find: every page of a product that is not open (or not known yet). */
export function hiddenRoutes(products: Products): ReadonlySet<RouteId> {
  const out = new Set<RouteId>();
  for (const [route, product] of Object.entries(PRODUCT_OF) as [RouteId, Product][]) {
    if (productOpen(products[product]) !== true) out.add(route);
  }
  return out;
}

/** What the page says to someone who follows a link to a product the workspace does not have. */
export function missingLine(product: Product, state: ProductState): { title: string; text: string } {
  const name = PRODUCT_LABEL[product];
  if (state === "suspended") {
    return { title: `${name} is paused for this workspace`, text: `Superhyre has paused ${name} here. An owner or admin can ask Superhyre about it.` };
  }
  if (state === "requested") {
    return { title: `${name} isn't on yet`, text: `This workspace has asked Superhyre for ${name}. It opens here once it's turned on.` };
  }
  return { title: `This workspace doesn't have ${name}`, text: `${name} isn't part of this workspace. An owner or admin can ask Superhyre to add it.` };
}

/* ── the store ─────────────────────────────────────────────────────────────── */

/** Every product open: the console without a workspace to ask about (fixtures, prototype mode). */
export const ALL_OPEN: Products = { sourcing: "active", outreach: "active" };
const LOADING: Products = { sourcing: "loading", outreach: "loading" };

type Ask = (org: string, product: Product) => Promise<ProductStatus | "unknown">;

/** `core.has_product`, as the signed-in person. */
const askDatabase: Ask = async (org, product) => {
  const { data, error } = await supabase.schema("core").rpc("has_product", { p_org: org, p_product: product });
  return error ? "unknown" : statusFrom(data);
};

let current: Products = ALL_OPEN;
let forOrg: string | null = null;
let asking = 0;
const listeners = new Set<() => void>();

function publish(next: Products): void {
  current = next;
  for (const fn of listeners) fn();
}

/**
 * Reads the workspace's products (again, when `force`). `null` is no workspace to ask about: every product stays open
 * and the console's own rules apply.
 */
export async function loadProducts(org: string | null, { force = false, ask = askDatabase }: { force?: boolean; ask?: Ask } = {}): Promise<Products> {
  if (!org) {
    forOrg = null;
    asking += 1;
    publish(ALL_OPEN);
    return current;
  }
  if (org === forOrg && !force) return current;
  const mine = ++asking;
  if (org !== forOrg) publish(LOADING);
  forOrg = org;
  const answers = await Promise.all(PRODUCTS.map((p) => ask(org, p).catch(() => "unknown" as const)));
  /* A newer question (another workspace, a sign-out) has the last word. */
  if (mine !== asking) return current;
  publish({ sourcing: answers[0] ?? "unknown", outreach: answers[1] ?? "unknown" });
  return current;
}

export function productsNow(): Products {
  return current;
}

/** For tests: back to the first state. */
export function resetProducts(): void {
  forOrg = null;
  asking += 1;
  current = ALL_OPEN;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The products of the workspace on screen. */
export function useProducts(): Products {
  return useSyncExternalStore(subscribe, productsNow, productsNow);
}

/** Asks about this workspace when it changes, and again when the tab comes back into view (a change made meanwhile). */
export function useLoadProducts(org: string | null): void {
  useEffect(() => {
    void loadProducts(org);
    if (!org) return;
    const again = () => { if (!document.hidden) void loadProducts(org, { force: true }); };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [org]);
}
