import type { Envelope } from "../api/analytics";
import { LIVE } from "../api/client";
import { periodDays, periodName, shortDay, type Filters } from "../analyticsFilters";
import { useCampaignRows, useClients, useMemberList } from "../campaignStore";

/**
 * What a page is about, in words, for its one-line summary: the period, one campaign or client (or all), one member
 * when one is picked; and the comparison, said once in the filter bar.
 */

export function useScopeWords(filters: Filters): { what: string; who: string | null } {
  const rows = useCampaignRows();
  const { clients } = useClients();
  const members = useMemberList();
  const campaign = filters.campaignId ? rows.find((r) => r.id === filters.campaignId)?.name ?? "one campaign" : null;
  const client = !campaign && filters.clientId ? clients.find((c) => c.id === filters.clientId)?.name ?? "one client" : null;
  const member = filters.userId ? members.members.find((m) => m.userId === filters.userId) : null;
  const who = filters.userId ? (member ? member.fullName?.trim() || member.email || "one member" : LIVE ? "one member" : filters.userId) : null;
  return { what: campaign ?? client ?? "", who };
}

/** "Last 30 days" or "3 Oct to 12 Oct". */
export const periodWords = (f: Filters): string => periodName(f.period);

/** "In the last 30 days", for a sentence. */
export const inPeriod = (f: Filters): string =>
  f.period.kind === "days" ? `In the last ${f.period.days} days` : `From ${shortDay(f.period.from)} to ${shortDay(f.period.to)}`;

/** "these 30 days", for "Nothing in these 30 days." */
export const thesePeriod = (f: Filters): string => (f.period.kind === "days" ? `these ${f.period.days} days` : "these days");

/** The comparison, said once: "14 Nov to 13 Dec, against 15 Oct to 13 Nov". */
export function againstWords(p: Envelope["period"] | null | undefined, f: Filters): string | null {
  if (p && p.from && p.to && p.prevFrom && p.prevTo) return `${shortDay(p.from)} to ${shortDay(p.to)}, against ${shortDay(p.prevFrom)} to ${shortDay(p.prevTo)}`;
  return `Against the ${periodDays(f.period)} days before`;
}
