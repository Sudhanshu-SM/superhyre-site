/**
 * The automated search set-up panel is one panel for the whole console (AutoSearchPanel.tsx, mounted once in Console). Anything that
 * offers it (the sidebar row, the Sourced page's line, the chat's "keep looking" offer, the campaign mark) opens it here.
 */
const EVENT = "sh:auto-search";

export type AutoSearchOpen = { campaignId: string; startOn?: boolean };

export function openAutoSearch(campaignId: string, startOn = false): void {
  window.dispatchEvent(new CustomEvent<AutoSearchOpen>(EVENT, { detail: { campaignId, startOn } }));
}

export function onOpenAutoSearch(handler: (open: AutoSearchOpen) => void): () => void {
  const listen = (e: Event) => handler((e as CustomEvent<AutoSearchOpen>).detail);
  window.addEventListener(EVENT, listen);
  return () => window.removeEventListener(EVENT, listen);
}

/** A person was opened somewhere: every list showing "New" for them clears it. */
const SEEN = "sh:person-seen";
export function announceSeen(campaignId: string, people: string[] | "all"): void {
  window.dispatchEvent(new CustomEvent(SEEN, { detail: { campaignId, people } }));
}
export function onSeen(handler: (d: { campaignId: string; people: string[] | "all" }) => void): () => void {
  const listen = (e: Event) => handler((e as CustomEvent<{ campaignId: string; people: string[] | "all" }>).detail);
  window.addEventListener(SEEN, listen);
  return () => window.removeEventListener(SEEN, listen);
}

/** Opens the filter panel beside the chat at one group (e.g. "industry"): filters are set there and nowhere else (owner, 8 Dec). */
const FILTERS = "sh:open-filters";
export function openFiltersAt(group: string): void {
  window.dispatchEvent(new CustomEvent(FILTERS, { detail: { group } }));
}
export function onOpenFiltersAt(handler: (group: string) => void): () => void {
  const listen = (e: Event) => handler((e as CustomEvent<{ group: string }>).detail.group);
  window.addEventListener(FILTERS, listen);
  return () => window.removeEventListener(FILTERS, listen);
}
