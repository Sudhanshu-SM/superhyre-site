import type { AutoSearchSettings, AutoSearchStatus } from "./api/autoSearch";
import type { SceneState } from "./AutoSearchScene";

/**
 * Automated search in words: the mark's hover text, the Sourcing page's status line, the header chip's "8 found today", and the
 * settings' cost line. Pure, so each state is a line in a test (docs/plans/automated-search.md).
 */

/** "3 pm", "3:30 pm", or "tomorrow around 9 am" / "Monday 9 am" when it is not today. */
export function whenWords(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const h = at.getHours();
  const m = at.getMinutes();
  const clock = `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(at) - day(now)) / 86_400_000);
  if (days <= 0) return clock;
  if (days === 1) return `tomorrow ${clock}`;
  return `${at.toLocaleDateString("en-GB", { weekday: "long" })} ${clock}`;
}

const newWords = (n: number) => (n > 0 ? `${n} found today` : null);

/** How many people wait, from the server's reason ("15 people are waiting for you…"); null when it does not say. */
const waitingOf = (reason: string | null): number | null => {
  const m = reason ? /(\d+)\s+(?:people|person)/.exec(reason) : null;
  return m ? Number(m[1]) : null;
};

function restingWords(s: AutoSearchStatus): string {
  const n = waitingOf(s.reason);
  const who = n === null ? "People are" : `${n} ${n === 1 ? "person is" : "people are"}`;
  return `Resting: ${who} waiting for you. It starts again when you review.`;
}

/** The mark's hover text; null when automated search is off (no mark is drawn). */
export function markWords(s: AutoSearchStatus | null | undefined, now: Date = new Date()): string | null {
  if (!s || s.state === "off") return null;
  const parts = (...xs: Array<string | null>) => xs.filter(Boolean).join(" · ");
  if (s.state === "searching") return parts("Searching now", newWords(s.newToday));
  if (s.state === "on") {
    const next = whenWords(s.nextAt, now);
    return parts("On", next ? `next search around ${next}` : null, newWords(s.newToday));
  }
  if (s.state === "resting") return restingWords(s);
  if (s.state === "exhausted") return "Searched everywhere your filters allow. Widen the search?";
  return parts("Paused", s.reason && !/^paused/i.test(s.reason) ? s.reason : null);
}

/** The Sourced page's line under the title; null when off (the page offers a quiet "Search on its own" link instead). */
export function statusLine(s: AutoSearchStatus | null | undefined, now: Date = new Date()): string | null {
  if (!s || s.state === "off") return null;
  const parts = (...xs: Array<string | null>) => xs.filter(Boolean).join(" · ");
  if (s.state === "searching") return parts("Automated search is looking now", newWords(s.newToday));
  if (s.state === "on") {
    const next = whenWords(s.nextAt, now);
    return parts("Automated search on", newWords(s.newToday), next ? `next look ${next}` : null);
  }
  if (s.state === "resting") return restingWords(s);
  if (s.state === "exhausted") return "Automated search has looked everywhere your filters allow.";
  return parts("Automated search paused", newWords(s.newToday));
}

/** The header chip's lead: "8 found today", only while it is on and has found someone today. */
export const chipWords = (s: AutoSearchStatus | null | undefined): string | null =>
  s && s.state !== "off" && s.newToday > 0 ? `${s.newToday} found today` : null;

/** "About 3 credits a week at this pace". */
export const creditWords = (credits: number): string =>
  `About ${credits} ${credits === 1 ? "credit" : "credits"} a week at this pace`;

/** "Mon–Fri · 9 am – 7 pm" for the settings' summary. */
export function hoursWords(s: Pick<AutoSearchSettings, "days" | "from" | "to">): string {
  const clock = (t: string) => {
    const [h = 0, m = 0] = t.split(":").map(Number);
    return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
  };
  return `${s.days === "weekdays" ? "Mon–Fri" : "Every day"} · ${clock(s.from)} – ${clock(s.to)}`;
}

/** Where a person on the Sourced page came from, for the card's caption: "Found on its own · DB-1". Null for a search a person ran. */
export function foundWords(row: { foundOnOwn?: boolean; source?: string }): string | null {
  if (!row.foundOnOwn) return null;
  const where = row.source === "apollo" ? "DB-2" : row.source === "apify" ? "DB-3" : row.source === "ours" ? "our pool" : row.source === "crustdata" ? "DB-1" : null;
  return where ? `Found on its own · ${where}` : "Found on its own";
}

/** "8 new since you last looked, 11:40 am": the Sourced page's line above what automated search found since the last visit. */
export function sinceWords(n: number, lastLooked: number): string {
  const d = new Date(lastLooked);
  const h = d.getHours();
  const m = d.getMinutes();
  const clock = `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  const today = new Date().toDateString() === d.toDateString();
  const when = today ? clock : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${clock}`;
  return `${n} new since you last looked, ${when}`;
}

/**
 * Splits a list into what automated search found after the person last looked, and the rest, keeping each part's order. Nothing is new
 * on a first visit (no last look): the whole list is "earlier".
 */
export function splitSince<T extends { foundVia?: string; foundAt?: number }>(list: readonly T[], lastLooked: number | null): { fresh: T[]; earlier: T[] } {
  if (!lastLooked) return { fresh: [], earlier: [...list] };
  const fresh: T[] = [];
  const earlier: T[] = [];
  for (const c of list) (c.foundVia && (c.foundAt ?? 0) > lastLooked ? fresh : earlier).push(c);
  return { fresh, earlier };
}

/** The last time this person opened a campaign's Sourced page, kept in the browser (per person and campaign). */
const lookKey = (userId: string, campaignId: string) => `sh.sourced.looked.${userId}.${campaignId}`;
export function readLastLooked(userId: string, campaignId: string): number | null {
  try {
    const v = Number(window.localStorage.getItem(lookKey(userId, campaignId)));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
export function markLooked(userId: string, campaignId: string, at = Date.now()): void {
  try {
    window.localStorage.setItem(lookKey(userId, campaignId), String(at));
  } catch {
    /* private mode: every visit is a first one */
  }
}

const placeOf = (source: string) => (source === "apollo" ? "DB-2" : source === "apify" ? "DB-3" : source === "ours" ? "our pool" : source === "crustdata" ? "DB-1" : "elsewhere");

/** The Overview's "Found on its own this week" lines, one per place it looked, biggest first; empty when it found nobody. */
export function foundOnOwnLines(rows: readonly { source: string; found: number; strong: number }[] | undefined): string[] {
  return [...(rows ?? [])]
    .filter((r) => r.found > 0)
    .sort((a, b) => b.found - a.found)
    .map((r) => `${r.found} from ${placeOf(r.source)}${r.strong > 0 ? `, ${r.strong} strong ${r.strong === 1 ? "fit" : "fits"}` : ""}`);
}

/** The settings' footer: the state in a few words ("Next around 3:30 pm", "Resting · 27 waiting"). */
export function shortWords(s: AutoSearchStatus | null | undefined, now: Date = new Date()): string {
  if (!s || s.state === "off") return "Off";
  if (s.state === "searching") return "Searching now";
  if (s.state === "on") {
    const next = whenWords(s.nextAt, now);
    return next ? `Next around ${next}` : "On";
  }
  if (s.state === "resting") {
    const n = waitingOf(s.reason);
    return n === null ? "Resting" : `Resting · ${n} waiting`;
  }
  if (s.state === "exhausted") return "Used every search";
  return "Paused";
}

/**
 * Which picture automated search's scene plays for a status (the sidebar's and the Sourcing page's). People already waiting come
 * first: a company list still being made behind them is no reason to say "Getting ready" (owner, 8 Dec). `mapping`: the company
 * walk is still making its list.
 */
export function sceneOf(status: AutoSearchStatus | null | undefined, mapping = false): SceneState {
  if (!status || status.state === "off") return "off";
  if (status.state === "searching") return "looking";
  if (status.state === "paused") return "paused";
  if (status.state === "resting") return "ready";
  if (status.state === "exhausted") return "done";
  return mapping ? "looking" : "waiting";
}
