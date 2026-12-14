import type { MatchDisplay } from "../../api/agent";
import type { Candidate, Verdict } from "../../sourcing";

/**
 * What the Sourcing page's feed shows, worked out from the people found. Pure: every rule here is a line in a test
 * (__tests__/sourcingFeed.test.ts), and the components only draw what these functions return.
 *
 * "Show" narrows the people already found. It is not the search's filters (those are the left column), so it never
 * costs anything and never changes who the next search brings in.
 */

export type FitTone = MatchDisplay["tone"];
export type FitShown = "all" | "strong" | "good" | "partial";
export type SortBy = "newest" | "fit" | "years";
/** Which people the feed lists: those still waiting for a decision, or the ones shortlisted (owner, 14 Dec 2026). */
export type FeedList = "waiting" | "shortlisted";

export type ShowState = {
  list: FeedList;
  fit: FitShown;
  newOnly: boolean;
  /** Typed into the name or company box. */
  query: string;
  sort: SortBy;
};

export const DEFAULT_SHOW: ShowState = { list: "waiting", fit: "all", newOnly: false, query: "", sort: "fit" };

/** Best first: the order fit levels are listed and sorted in. */
const FIT_RANK: Record<FitTone, number> = { strong: 0, good: 1, partial: 2, needs_evidence: 3, not_scored: 4, ruled_out: 5 };

/** A person's fit as one tone. Someone the ranking has not read yet is "not scored", never a miss. */
export function fitToneOf(c: Pick<Candidate, "result" | "scored">): FitTone {
  if (c.result?.display) return c.result.display.tone;
  return c.scored === false ? "not_scored" : "partial";
}

/** The fit in words, as the server says it ("Strong fit"), or the plain word for a tone it did not label. */
export function fitLabelOf(c: Pick<Candidate, "result" | "scored">): string {
  if (c.result?.display?.label) return c.result.display.label;
  return FIT_WORDS[fitToneOf(c)];
}

const FIT_WORDS: Record<FitTone, string> = {
  strong: "Strong fit",
  good: "Good fit",
  partial: "Partial fit",
  needs_evidence: "Needs more evidence",
  not_scored: "Not scored yet",
  ruled_out: "Ruled out",
};

/** New: found, and not opened by this member yet (on the server), and not opened on this visit either. */
export const isNew = (c: Pick<Candidate, "id" | "newToMe">, seen: ReadonlySet<string>): boolean => !!c.newToMe && !seen.has(c.id);

function matchesQuery(c: Candidate, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [c.name, c.headline, c.current?.name, c.location].some((text) => text?.toLowerCase().includes(q));
}

/** Everyone shortlisted, by the server or on this visit. */
export const shortlistedOf = (people: readonly Candidate[], decisions: Readonly<Record<string, Verdict>>): Candidate[] =>
  people.filter((c) => decisions[c.id] === "shortlisted");

/**
 * The people still waiting for a decision, narrowed by Show. People decided on this visit stay out (their card leaves
 * the list with a short animation; the toast offers Undo). On the Shortlisted list: the people shortlisted, narrowed
 * only by the name box (fit and New are about deciding, which is done).
 */
export function narrowPeople(
  people: readonly Candidate[],
  decisions: Readonly<Record<string, Verdict>>,
  seen: ReadonlySet<string>,
  show: ShowState,
): Candidate[] {
  if (show.list === "shortlisted") return people.filter((c) => decisions[c.id] === "shortlisted" && matchesQuery(c, show.query));
  return people.filter(
    (c) =>
      !decisions[c.id] &&
      (show.fit === "all" || fitToneOf(c) === show.fit) &&
      (!show.newOnly || isNew(c, seen)) &&
      matchesQuery(c, show.query),
  );
}

const byFit = (a: Candidate, b: Candidate) => FIT_RANK[fitToneOf(a)] - FIT_RANK[fitToneOf(b)];
const byNewest = (a: Candidate, b: Candidate) => (b.foundAt ?? 0) - (a.foundAt ?? 0);
const byYears = (a: Candidate, b: Candidate) => (b.totalYears ?? 0) - (a.totalYears ?? 0);

export function sortPeople(people: readonly Candidate[], sort: SortBy): Candidate[] {
  const order = sort === "fit" ? [byFit, byNewest] : sort === "years" ? [byYears, byFit] : [byNewest, byFit];
  return [...people].sort((a, b) => {
    for (const compare of order) {
      const d = compare(a, b);
      if (d !== 0) return d;
    }
    return 0;
  });
}

/** `namesFit`: the group's title already says its people's fit (Best fit), so their cards do not say it again. */
export type FeedGroup = { key: string; title: string; people: Candidate[]; namesFit?: boolean };

/** People found within this long of the first of a batch belong to that batch. */
const BATCH_WINDOW_MS = 15 * 60_000;

function timeOfDay(at: Date): string {
  return at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** "Just now", "Today 13:02", "Yesterday 15:27", "8 Dec 15:27". */
export function whenFound(at: number, now: Date = new Date()): string {
  if (now.getTime() - at < 10 * 60_000) return "Just now";
  const day = new Date(at);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (at >= startOfToday) return `Today ${timeOfDay(day)}`;
  if (at >= startOfToday - 86_400_000) return `Yesterday ${timeOfDay(day)}`;
  return `${day.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} ${timeOfDay(day)}`;
}

function batchTitle(people: readonly Candidate[], now: Date): string {
  const first = people[0];
  const when = first?.foundAt ? whenFound(first.foundAt, now) : "Earlier";
  const by = first?.foundVia ? "from automated search" : "found";
  return `${when} · ${people.length} ${by}`;
}

/**
 * The feed's groups. Newest first: one group a batch (people found together, by the same kind of search), best fit
 * first inside it. Best fit: one group a fit level. Most years: one list, no groups.
 */
export function groupPeople(people: readonly Candidate[], sort: SortBy, now: Date = new Date()): FeedGroup[] {
  if (!people.length) return [];
  if (sort === "years") return [{ key: "all", title: "", people: sortPeople(people, "years") }];
  if (sort === "fit") {
    const groups = new Map<FitTone, Candidate[]>();
    for (const c of sortPeople(people, "fit")) groups.set(fitToneOf(c), [...(groups.get(fitToneOf(c)) ?? []), c]);
    return [...groups].map(([tone, list]) => ({ key: tone, title: `${FIT_WORDS[tone]} · ${list.length}`, people: list, namesFit: true }));
  }
  const batches: Candidate[][] = [];
  for (const c of sortPeople(people, "newest")) {
    const batch = batches[batches.length - 1];
    const head = batch?.[0];
    const sameBatch =
      head && !!head.foundVia === !!c.foundVia && (head.foundAt ?? 0) - (c.foundAt ?? 0) <= BATCH_WINDOW_MS && !!head.foundAt === !!c.foundAt;
    if (batch && sameBatch) batch.push(c);
    else batches.push([c]);
  }
  return batches.map((batch) => {
    const list = sortPeople(batch, "fit");
    // Keyed by the batch's first find, which stays put while a search adds people: the group stays mounted and only
    // the newcomers animate in.
    const first = batch[batch.length - 1];
    return { key: `${first?.foundAt ?? "earlier"}-${first?.id}`, title: batchTitle(list, now), people: list };
  });
}

/** How many of the people found are new for this member. */
export const newCount = (people: readonly Candidate[], seen: ReadonlySet<string>): number => people.filter((c) => isNew(c, seen)).length;

/** How many came in new on this visit, opened or not: the batch the "6 new" count works down from. */
export const newTotal = (people: readonly Candidate[]): number => people.filter((c) => c.newToMe).length;

/** The next person still new after the open one, in the feed's order, coming round to the top; null when none is left. */
export function nextNewId(order: readonly string[], openId: string | null, newIds: ReadonlySet<string>): string | null {
  const from = openId ? order.indexOf(openId) : -1;
  for (let i = 1; i <= order.length; i++) {
    const id = order[(from + i + order.length) % order.length];
    if (id && id !== openId && newIds.has(id)) return id;
  }
  return null;
}

/** How many of the people waiting sit under each fit tab: "All 19 · Strong 12 · Good 4 · Partial 3". */
export function fitCounts(people: readonly Candidate[]): Record<FitShown, number> {
  const n: Record<FitShown, number> = { all: people.length, strong: 0, good: 0, partial: 0 };
  for (const c of people) {
    const t = fitToneOf(c);
    if (t === "strong" || t === "good" || t === "partial") n[t] += 1;
  }
  return n;
}
