import type { Median, Ratio } from "../api/analytics";
import { fmt, SMALL_N } from "../analyticsView";

/**
 * How the Analytics section writes numbers (docs/plans/analytics-section.md, 12.6), in one place so the pages agree
 * and the rules are tested:
 *
 *   counts         Indian grouping                      1,24,500
 *   rates          whole percent, then the count        31% · 12 of 39   (under 5: the count only, "2 of 4")
 *   a change       words, no arrows, no colour here     4 more · 2 fewer · the same
 *   a rate change  points                               up 3 points
 *   step ratios    "1 for every N"                      1 for every 2.5 interviews
 *   talk time      hours and minutes; m and s under 1h  3h 12m · 7m 50s
 *   days           one decimal under 10                 6.5 days · 21 days
 *   dates          weekday, day, short month            Fri 11 Dec  (the year only when it is not this one)
 *   times          24-hour, the viewer's own zone       16:20  (only on calls and meetings)
 *   nothing        an en dash in a cell                 –
 */

export { fmt };
export const DASH = "–";

/** Whether a share is shown as a percentage at all: 5 or more behind it. */
export const showsPercent = (r: Ratio | null | undefined): boolean =>
  !!r && r.of >= SMALL_N && !r.smallN && r.rate !== null;

/** A share as its two parts: the main figure ("31%" or "2 of 4") and the count beside a percentage ("12 of 39"). */
export function rateParts(r: Ratio | null | undefined): { main: string; count: string | null } {
  if (!r || r.of === 0) return { main: DASH, count: null };
  if (!showsPercent(r)) return { main: `${fmt(r.n)} of ${fmt(r.of)}`, count: null };
  return { main: `${Math.min(100, Math.max(0, Math.round(r.rate as number)))}%`, count: `${fmt(r.n)} of ${fmt(r.of)}` };
}

/** "31% · 12 of 39", "2 of 4", or "–". */
export function rateText(r: Ratio | null | undefined): string {
  const { main, count } = rateParts(r);
  return count ? `${main} · ${count}` : main;
}

/** "4 more", "2 fewer", "the same". */
export function changeWords(n: number, prev: number): string {
  /* Says what it is compared with (owner, 14 Dec 2026): "90 people found, 90 more" read as a second count. */
  if (n === prev) return "same as before";
  return `${fmt(Math.abs(n - prev))} ${n > prev ? "more" : "fewer"} than before`;
}

/** Whether a good thing rose (written in the sage text colour; a fall is plain muted text). */
export const rose = (n: number, prev: number): boolean => n > prev;

/** A share's change in points ("up 3 points"); null when either side is too small to be a percentage. */
export function pointsChange(now: Ratio | null | undefined, before: Ratio | null | undefined): string | null {
  if (!showsPercent(now) || !showsPercent(before)) return null;
  const d = Math.round(now!.rate as number) - Math.round(before!.rate as number);
  if (d === 0) return "the same share";
  return `${d > 0 ? "up" : "down"} ${Math.abs(d)} ${Math.abs(d) === 1 ? "point" : "points"}`;
}

/** One decimal under 10, whole above; never "7.0". */
export function oneDecimal(v: number): string {
  if (v >= 10) return fmt(Math.round(v));
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/**
 * The ratio between two neighbouring steps in words: "1 for every 4" (the step before over this step). Null when this
 * step is 0 (there is no ratio to state) or the step before is (nothing led to it).
 */
export function stepRatio(before: number, now: number, noun?: string): string | null {
  if (now <= 0 || before <= 0) return null;
  const n = oneDecimal(before / now);
  return `1 for every ${n === "1" ? "1" : n}${noun ? ` ${noun}` : ""}`;
}

/** "3h 12m", "7m 50s", "31s"; "–" for nothing. */
export function duration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return DASH;
  const s = Math.round(seconds);
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.round((s % 3600) / 60);
    return m === 60 ? `${h + 1}h 0m` : `${h}h ${m}m`;
  }
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** "6.5 days", "21 days", "1 day"; "Not enough yet" with fewer than 3 values behind a median. */
export function daysText(m: Median | null | undefined): string {
  const v = m?.days;
  if (v === null || v === undefined) return "Not enough yet";
  const t = oneDecimal(v);
  return `${t} ${t === "1" ? "day" : "days"}`;
}

/** "in 6 hours", "within the hour", "in 2 days"; "Not enough yet" for a median with too few values. */
export function hoursText(m: Median | null | undefined): string {
  const v = m?.hours;
  if (v === null || v === undefined) return "Not enough yet";
  if (v < 1) return "within the hour";
  if (v < 48) {
    const h = Math.round(v);
    return `in ${h} ${h === 1 ? "hour" : "hours"}`;
  }
  const d = Math.round(v / 24);
  return `in ${d} days`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** A YYYY-MM-DD or an ISO time as a local date; a bare day is read at noon so no zone moves it. */
function dateOf(s: string): Date | null {
  if (!s) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00`) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "Fri 11 Dec", with the year when it is not this one. */
export function dayText(s: string, now: Date = new Date()): string {
  const d = dateOf(s);
  if (!d) return s;
  const year = d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}

/** "Friday 11 December": a day's heading in a list grouped by day. */
export function dayHeading(s: string, now: Date = new Date()): string {
  const d = dateOf(s);
  if (!d) return s;
  const year = d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${WEEKDAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}${year}`;
}

/** "16:20", in the viewer's own time zone. Only calls and meetings carry a time. */
export function timeText(iso: string): string {
  const d = dateOf(iso);
  if (!d) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "here since March", "here since March 2025". */
export function hereSince(joinedAt: string | null | undefined, now: Date = new Date()): string | null {
  const d = joinedAt ? dateOf(joinedAt.slice(0, 10)) : null;
  if (!d) return null;
  return `here since ${MONTHS_LONG[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`}`;
}

/** "joined 2 Dec". */
export function joinedText(joinedAt: string | null | undefined): string | null {
  const d = joinedAt ? dateOf(joinedAt.slice(0, 10)) : null;
  return d ? `joined ${d.getDate()} ${MONTHS[d.getMonth()]}` : null;
}

/** Days since a date, whole. */
export function daysSince(s: string | null | undefined, now: Date = new Date()): number | null {
  const d = s ? dateOf(s.slice(0, 10)) : null;
  if (!d) return null;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86_400_000));
}

/** "Meera", "Meera and Arjun", "Meera, Arjun and Kavya". */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] || name;

/** "1 person", "3 people"; any noun with its own plural. */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${fmt(n)} ${n === 1 ? one : many}`;
}

/** The middle of a phone number the viewer may not see: "+91 98••• ••210". */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\s+/g, "");
  if (digits.length < 7) return phone;
  const head = digits.slice(0, digits.startsWith("+") ? 5 : 2);
  const tail = digits.slice(-3);
  return `${head.slice(0, 3)} ${head.slice(3)}••• ••${tail}`.replace(/\s+/g, " ").trim();
}

/** How old the figures on screen are, past five minutes: "As of 16:42". Null while they are fresh. */
export function asOfText(at: number | null, now = Date.now()): string | null {
  if (!at || now - at < 5 * 60_000) return null;
  return `As of ${timeText(new Date(at).toISOString())}`;
}
