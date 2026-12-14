import type { EmptyArtName } from "../../EmptyArt";

/**
 * Which empty state the feed shows, if any, what it says and which of the console's illustrations goes with it. Pure
 * (tested in __tests__/sourcingFeed.test.ts): the feed only draws what this returns.
 */

export type EmptyKind = "no-jd" | "ready" | "searching" | "nobody-new" | "failed" | "all-reviewed" | "hidden-by-show" | "no-shortlist";

export type EmptyInput = {
  /** The people found could not be read. */
  failed: boolean;
  /** Everyone the campaign's searches found, decided or not. */
  found: number;
  /** Found and still waiting for a decision. */
  waiting: number;
  /** Waiting, and inside what Show lets through. */
  shown: number;
  hasJd: boolean;
  searching: boolean;
  /** The source has nobody new inside the filters. */
  exhausted: boolean;
  /** The Shortlisted list is open, and how many are on it. */
  list?: "waiting" | "shortlisted";
  shortlisted?: number;
};

export function emptyKindOf(s: EmptyInput): EmptyKind | null {
  if (s.found === 0) {
    if (s.failed) return "failed";
    if (s.searching) return "searching";
    if (!s.hasJd) return "no-jd";
    return s.exhausted ? "nobody-new" : "ready";
  }
  if (s.list === "shortlisted") return (s.shortlisted ?? 0) === 0 ? "no-shortlist" : s.shown === 0 ? "hidden-by-show" : null;
  if (s.waiting === 0) return s.searching ? "searching" : "all-reviewed";
  return s.shown === 0 ? "hidden-by-show" : null;
}

export type EmptyAction = "add-jd" | "search" | "auto-search" | "retry" | "clear-show" | "edit-filters";

export type EmptyCopy = {
  /** The illustration (assets/empty), sized by how much the state matters; none while searching, which shows the loader. */
  art: { name: EmptyArtName; size: number } | null;
  title: string;
  line: string;
  actions: ReadonlyArray<readonly [EmptyAction, string]>;
};

export const EMPTY_COPY: Record<EmptyKind, EmptyCopy> = {
  "no-jd": {
    art: { name: "form-clipboard", size: 184 },
    title: "Start with the job description",
    line: "Add it and I'll set up the filters on the left from it. You can change any of them.",
    actions: [["add-jd", "Add job description"]],
  },
  ready: {
    art: { name: "empty-candidates", size: 200 },
    title: "Ready when you are",
    line: "Search now, or turn on automated search and I'll find people through the day.",
    actions: [["search", "Search now"], ["auto-search", "Turn on automated search"]],
  },
  searching: {
    art: null,
    title: "Looking for people",
    line: "New people appear here as soon as they're found.",
    actions: [],
  },
  "nobody-new": {
    art: { name: "empty-no-matches", size: 184 },
    title: "Nobody new matches right now",
    line: "Unlock a filter, or try another database.",
    actions: [["edit-filters", "Change filters"]],
  },
  failed: {
    art: { name: "err-network", size: 168 },
    title: "Couldn't read the people found",
    line: "Nothing was lost. Try again in a moment.",
    actions: [["retry", "Try again"]],
  },
  "all-reviewed": {
    art: { name: "empty-approvals", size: 184 },
    title: "You've gone through everyone",
    line: "Nice work. Find more whenever you're ready.",
    actions: [["search", "Find more"]],
  },
  "hidden-by-show": {
    art: { name: "empty-search", size: 152 },
    title: "Nobody here with these choices",
    line: "The people found are still there. Show everyone to see them.",
    actions: [["clear-show", "Show everyone"]],
  },
  "no-shortlist": {
    art: { name: "empty-candidates", size: 152 },
    title: "Nobody shortlisted yet",
    line: "Shortlist people from the list and they gather here, ready for outreach.",
    actions: [["clear-show", "Back to the people found"]],
  },
};
