import type { Envelope, OverviewAnalytics, Ratio } from "./api/analytics";
import { periodDays, periodLabel, previousLabel, shortDay, type Filters, type Period } from "./analyticsFilters";
import type { Cell, Table } from "./xlsx";

/**
 * Wording and shaping for the Analytics page, apart from the components so what a person reads is tested: a
 * share of fewer than 5 is a count ("2 of 4"), a change is a sentence and a missing number is a dash and never
 * a zero.
 */

/* ── numbers ── */

/** Fewer than this many in the whole and a percentage is noise: the page says "2 of 4". */
export const SMALL_N = 5;
export const smallN = (of: number): boolean => of < SMALL_N;

/** n of `of`, the way the API sends it: a whole percent, and no percent at all when `of` is under 5. */
export function toRatio(n: number, of: number): Ratio {
  const small = smallN(of);
  return { n, of, rate: small ? null : Math.min(100, Math.max(0, Math.round((n / of) * 100))), smallN: small };
}

/** "29%", "2 of 4", or "–" when there was nothing to divide. A count under 5 is never shown as a percentage. */
export function ratioText(r: Ratio | null | undefined): string {
  if (!r || r.of === 0) return "–";
  if (r.smallN || r.of < SMALL_N || r.rate === null) return `${r.n} of ${r.of}`;
  return `${Math.min(100, Math.max(0, Math.round(r.rate)))}%`;
}

/** "17 of 58" beside a percentage; "" when the share is already a count. */
export function ratioDetail(r: Ratio | null | undefined): string {
  if (!r || r.of === 0 || r.smallN || r.of < SMALL_N || r.rate === null) return "";
  return `${fmt(r.n)} of ${fmt(r.of)}`;
}

export const fmt = (n: number): string => n.toLocaleString("en-IN");

/**
 * How this period compares with the one before it, as a sentence with no colour in it:
 * "12 more than the 30 days before", "Same as the 30 days before".
 */
export function changeLine(n: number, prev: number, period: Period | { days: number }): string {
  const before = "kind" in period ? previousLabel(period) : `the ${period.days} days before`;
  if (n === prev) return `Same as ${before}`;
  const diff = Math.abs(n - prev);
  return `${fmt(diff)} ${n > prev ? "more" : "fewer"} than ${before}`;
}

/** A change as a glyph, a number and a sentence: up, down or level, never a colour. "↑ 12" and "12 more than the 30 days before". */
export function deltaOf(n: number, prev: number, period: { days: number }): { glyph: "↑" | "↓" | "→"; short: string; text: string } {
  return { glyph: n === prev ? "→" : n > prev ? "↑" : "↓", short: fmt(Math.abs(n - prev)), text: changeLine(n, prev, period) };
}

/** "6 Oct" for a day or the Monday a week starts on. */
export const dayLabel = (isoDay: string): string => shortDay(isoDay);

const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
export { plural };

/* ── empty states ── */

export type EmptyCopy = { head: string; text: string; action: { label: string; href: string } | null };

/** The one calm sentence the page says when there is nothing to draw, by why (the API says which). */
export function emptyCopy(reason: Envelope["emptyReason"], o: { days: number }): EmptyCopy {
  if (reason === "no_campaigns") {
    return { head: "Nothing to measure yet", text: "Start a campaign and this page fills in as people move through it.", action: { label: "Start a campaign", href: "#/campaigns" } };
  }
  /* no_activity, or anything else that left the page with nothing to draw */
  return { head: "A quiet stretch", text: `Nothing moved in the last ${o.days} days. Try a longer range or open a campaign to pick things up.`, action: null };
}

/* ── Overview ── */

/** The funnel's rate ids as the API names them, for the step each one leads into. */
const RATE_FOR_STEP: Readonly<Record<string, string>> = {
  shortlisted: "kept",
  contacted: "reachedOut",
  replied: "replied",
  interviewing: "interviewing",
  hired: "hired",
};

/**
 * What the API's own rate for a step counts, in words. It is a different population on purpose ("a person who
 * skipped a step is never read as having taken it"), so it is never printed beside the counts as if it were
 * their ratio: it is kept for the tooltip, with this definition.
 */
const COHORT_TEXT: Readonly<Record<string, (n: number, of: number) => string>> = {
  shortlisted: (n, of) => `Counting only people found by a search: ${fmt(n)} of ${fmt(of)} are on a shortlist. The shortlist also holds people added another way.`,
  contacted: (n, of) => `Of ${fmt(of)} on a shortlist, ${fmt(n)} were contacted.`,
  replied: (n, of) => `Of ${fmt(of)} contacted, ${fmt(n)} replied.`,
  interviewing: (n, of) => `Counting only people who were contacted: ${fmt(n)} of ${fmt(of)} moved to interview. Some reach an interview without a reply being noted.`,
  hired: (n, of) => `Counting only people who reached an interview: ${fmt(n)} of ${fmt(of)} were hired.`,
};

export type FunnelRow = {
  id: string;
  label: string;
  n: number;
  /** 0 to 1 of the widest step: the height of its level. */
  share: number;
  /**
   * The share of the step before that is on this one: this count over that count, the same two numbers the page
   * shows. One definition, so a printed percentage can always be checked against the counts beside it. Null on
   * the first step, and a count under 5 stays a count ("2 of 4").
   */
  fromPrev: Ratio | null;
  /** The share of everyone found, for the tooltip. Null on the first step. */
  ofFirst: Ratio | null;
  /** The API's own rate for this step, only when it counts a different population; for the tooltip. */
  cohort: { ratio: Ratio; text: string } | null;
};

/** The funnel as rows: label, count, level height, and what share of the step before reached it. */
export function funnelRows(f: OverviewAnalytics["funnel"]): FunnelRow[] {
  const top = Math.max(1, ...f.steps.map((s) => s.n));
  const first = f.steps[0];
  return f.steps.map((s, i) => {
    const prev = f.steps[i - 1];
    const fromPrev = prev ? toRatio(Math.min(s.n, prev.n), prev.n) : null;
    const rate = f.rates.find((r) => r.id === RATE_FOR_STEP[s.id]);
    const same = rate && fromPrev && rate.n === fromPrev.n && rate.of === fromPrev.of;
    const text = COHORT_TEXT[s.id];
    return {
      id: s.id,
      label: s.label,
      n: s.n,
      share: Math.min(1, s.n / top),
      fromPrev,
      ofFirst: first && i > 0 ? toRatio(Math.min(s.n, first.n), first.n) : null,
      cohort: rate && text && rate.of > 0 && !same ? { ratio: rate, text: text(rate.n, rate.of) } : null,
    };
  });
}

/** What a funnel step prints under its label: "38%", "2 of 4", or "–" on the first step. */
export const stepRate = (row: Pick<FunnelRow, "fromPrev">): string => (row.fromPrev ? ratioText(row.fromPrev) : "–");

/** The words for a screen reader, and the tooltip: "46% of the 223 on the shortlist reached Contacted". */
export function stepSentence(row: FunnelRow, prev: FunnelRow | undefined): string {
  if (!prev || !row.fromPrev) return `${fmt(row.n)} ${row.label.toLowerCase()}`;
  const share = ratioText(row.fromPrev);
  return `${fmt(row.n)} ${row.label.toLowerCase()}: ${share === `${row.fromPrev.n} of ${row.fromPrev.of}` ? share : `${share} (${fmt(row.fromPrev.n)} of ${fmt(row.fromPrev.of)})`} of ${prev.label.toLowerCase()}`;
}

/** The funnel as rows of a table, for "View as table" and the download. */
export function funnelTable(rows: readonly FunnelRow[]): Table {
  return table(
    ["Step", "People", "Share of the step before", "Share of everyone found"],
    rows.map((r) => [r.label, r.n, r.fromPrev ? ratioCell(r.fromPrev) : "", r.ofFirst ? ratioCell(r.ofFirst) : ""]),
  );
}

/** The step where the fewest of the step before carried on, in words; null when no step has 5 or more behind it. */
export function biggestDrop(rows: readonly FunnelRow[]): string | null {
  let worst: { from: FunnelRow; to: FunnelRow; rate: number } | null = null;
  for (let i = 1; i < rows.length; i += 1) {
    const to = rows[i] as FunnelRow;
    const from = rows[i - 1] as FunnelRow;
    const r = to.fromPrev;
    if (!r || r.smallN || r.rate === null) continue;
    if (!worst || r.rate < worst.rate) worst = { from, to, rate: r.rate };
  }
  return worst ? `Biggest drop: ${worst.from.label.toLowerCase()} to ${worst.to.label.toLowerCase()}.` : null;
}

/* ── CSV: tables from the rows already on the page ── */

const table = (headers: string[], rows: Cell[][]): Table => ({ headers, rows, widths: headers.map((h) => Math.max(12, h.length + 2)) });

/** A small table of rows already on the page, for "View as table" and the download. */
export const simpleTable = (headers: string[], rows: Cell[][]): Table => table(headers, rows);

/** A share as a spreadsheet cell: the percentage as text, or "2 of 4". */
export const ratioCell = (r: Ratio | null | undefined): Cell => (r && r.of > 0 ? ratioText(r) : "");

export function weeklyTable(rows: ReadonlyArray<{ start: string; interviews: number; hires: number }>): Table {
  return table(["Starting", "Moved to interview", "Hired"], rows.map((w) => [w.start.slice(0, 10), w.interviews, w.hires]));
}

/** "overview-trend-last-30-days.csv" or "overview-trend-2026-09-01-to-2026-09-30.csv". */
export function csvName(page: string, f: Pick<Filters, "period">): string {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const when = f.period.kind === "days" ? `last-${f.period.days}-days` : `${f.period.from}-to-${f.period.to}`;
  return `${slug(page)}-${when}.csv`;
}

/* ── the one factual line under a page's title ── */

/** "30 days, all campaigns. 5 hires, 46 replies, 30 moved to interview." Said plainly, from the page's own figures. */
export function summaryLine(period: Period, scope: string, parts: readonly string[]): string {
  const head = `${periodLabel(period)}, ${scope}.`;
  const body = parts.filter(Boolean).join(", ");
  return body ? `${head} ${body}.` : head;
}

/** "4 more than before", "3 fewer than before", "Same as before": the short comparison under a figure. */
export function againstBefore(n: number, prev: number): string {
  if (n === prev) return "Same as before";
  return `${fmt(Math.abs(n - prev))} ${n > prev ? "more" : "fewer"} than before`;
}

export { periodDays, periodLabel };
