import type { SourceMode } from "../../sources";

/** The page's short lines. Pure, so each is a line in a test (__tests__/sourcingFeed.test.ts). */

/** How many a press of Search asks for: any number the server takes for one search (1 to 50), 20 unless changed. */
export const SEARCH_MIN = 1;
export const SEARCH_MAX = 50;
export type SearchSize = number;
export const DEFAULT_SEARCH_SIZE: SearchSize = 20;

/** What a search costs, said before the press. DB-2 charges about a credit a person; our own database is free. */
export function costWords(mode: SourceMode, want: number): string {
  if (mode === "database") return "Free, from people already in our database";
  if (mode === "apollo") return `Up to ${want} people, about ${want} credits`;
  if (mode === "all") return `Up to ${want} people, about ${Math.floor(want / 2)} DB-2 credits`;
  return `Up to ${want} people`;
}

/** "30 found · 25 new for you", "No one found yet". */
export function foundLine(found: number, fresh: number): string {
  if (found === 0) return "No one found yet";
  return fresh > 0 ? `${found} found · ${fresh} new for you` : `${found} found`;
}

/** The header's People found value: "20", or "20 · 5 new" while some are new to this member. */
export function foundValue(found: number, fresh: number): string {
  if (found === 0) return "None yet";
  return fresh > 0 ? `${found} · ${fresh} new` : `${found}`;
}

/** "19 not scored yet". */
export const unscoredWords = (n: number): string => `${n} not scored yet`;

/** The sizes a search can ask for, each with a plain line about what it means. */
export const SEARCH_SIZES: ReadonlyArray<{ n: number; hint: string }> = [
  { n: 10, hint: "A quick look" },
  { n: 20, hint: "Recommended" },
  { n: 50, hint: "A wide sweep, takes longer" },
];
