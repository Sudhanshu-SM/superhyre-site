import { useEffect, useSyncExternalStore } from "react";
import type { RouteId } from "./nav";
import { supabase } from "./supabase";

/**
 * Which Superhyre products the workspace has, and the pages each one owns.
 *
 * The database decides. `public.my_workspace_products(p_org)` answers, in one call, a row `(product, status)` for
 * each product, with status `active`, `suspended`, `requested` or `none`, and only when the signed-in person is a
 * member of that workspace: anyone else gets no rows. It is granted to `authenticated` and runs as its definer, so
 * the person asks it directly with the publishable key. (It lives in `public` because the browser is served no
 * other schema; `core.has_product` is the same answer for the server.)
 *
 * A page that belongs to a product is shown only while that product is `active`. While the answer is on its way the
 * pages wait on a loader and the sidebar keeps them out, so nothing flashes in and out.
 *
 * When the answer cannot be had (the request fails, or it comes back with no rows), the workspace is treated as it
 * was before products existed: everything shows, and the API stays the one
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

/** One status, read strictly: anything else is not an answer. */
export function statusFrom(value: unknown): ProductStatus | "unknown" {
  return typeof value === "string" && STATUSES.includes(value) ? (value as ProductStatus) : "unknown";
}

type Answer = Readonly<Record<Product, ProductStatus | "unknown">>;
const NOT_KNOWN: Answer = { sourcing: "unknown", outreach: "unknown" };

/**
 * The function's rows, read strictly. No rows (not a member, or nothing could be read) is not knowing, never "doesn't
 * have it"; nor is a product missing from the rows, or a row twice with two different answers.
 */
export function productsFrom(rows: unknown): Answer {
  if (!Array.isArray(rows) || rows.length === 0) return NOT_KNOWN;
  const out: Record<Product, ProductStatus | "unknown"> = { ...NOT_KNOWN };
  const seen = new Set<Product>();
  for (const row of rows) {
    const product = (row as { product?: unknown } | null)?.product;
    if (product !== "sourcing" && product !== "outreach") continue;
    const status = statusFrom((row as { status?: unknown }).status);
    out[product] = seen.has(product) && out[product] !== status ? "unknown" : status;
    seen.add(product);
  }
  return out;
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

/** The workspace's rows, as the function gives them; or what it throws. */
type Ask = (org: string) => Promise<unknown>;

/** `public.my_workspace_products`, once per workspace, as the signed-in person. */
const askDatabase: Ask = async (org) => {
  const { data, error } = await supabase.rpc("my_workspace_products", { p_org: org });
  return error ? null : data;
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
  const answer = productsFrom(await ask(org).catch(() => null));
  /* A newer question (another workspace, a sign-out) has the last word. */
  if (mine !== asking) return current;
  publish(answer);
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
