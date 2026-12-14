import type { CallsFull } from "../api/analytics";
import type { CallOutcome, CallRow } from "../api/calls";

/**
 * Record lists on Analytics pages (every call, people moved): one day key, the search that also understands dates, and
 * the sample calls a console with no backend shows, spread over the period the filters pick.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** The local calendar day of an ISO time, "2026-12-14". */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * A search that names a day: "today", "yesterday", "mon" (the latest Monday), "14 dec", "dec 14", "14/12",
 * "2026-12-14". Anything else is not a day (null) and is searched as words.
 */
export function dayOfQuery(raw: string, now: Date = new Date()): string | null {
  const q = raw.trim().toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ");
  if (!q) return null;
  const at = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const back = (n: number) => { const d = new Date(now); d.setDate(d.getDate() - n); return d; };
  if (q === "today") return at(now);
  if (q === "yesterday") return at(back(1));
  const wd = q.length >= 3 && /^[a-z]+$/.test(q) ? FULL_WEEKDAYS.findIndex((w) => w.startsWith(q)) : -1;
  if (wd >= 0) {
    for (let n = 0; n < 7; n++) { const d = back(n); if (d.getDay() === wd) return at(d); }
  }
  let m = q.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${pad(+m[2]!)}-${pad(+m[3]!)}`;
  m = q.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/);
  if (m) return withYear(+m[1]!, +m[2]!, m[3], now);
  m = q.match(/^(\d{1,2}) ([a-z]{3,})(?: (\d{4}))?$/) ?? null;
  if (m) { const mo = monthOf(m[2]!); if (mo) return withYear(+m[1]!, mo, m[3], now); }
  m = q.match(/^([a-z]{3,}) (\d{1,2})(?: (\d{4}))?$/);
  if (m) { const mo = monthOf(m[1]!); if (mo) return withYear(+m[2]!, mo, m[3], now); }
  return null;
}

const FULL_WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function monthOf(w: string): number | null {
  const i = MONTHS.findIndex((m) => w.startsWith(m));
  return i >= 0 ? i + 1 : null;
}

function withYear(day: number, month: number, year: string | undefined, now: Date): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let y = year ? (year.length === 2 ? 2000 + +year : +year) : now.getFullYear();
  /* "20 Dec" typed on 3 Jan means the December just gone. */
  if (!year && new Date(y, month - 1, day) > now) y -= 1;
  return `${y}-${pad(month)}-${pad(day)}`;
}

/** Whether a row's words hold every word of the search; digits are compared without spaces or signs (phone numbers). */
export function hasWords(hay: ReadonlyArray<string | null | undefined>, q: string): boolean {
  const text = hay.filter(Boolean).join(" ").toLowerCase();
  const digits = text.replace(/[^0-9]/g, "");
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => {
    const d = w.replace(/[^0-9]/g, "");
    return text.includes(w) || (d.length >= 3 && d.length === w.replace(/[+\s-]/g, "").length && digits.includes(d));
  });
}

/* ── sample calls ── */

const PEOPLE: ReadonlyArray<readonly [string, string]> = [
  ["Zoya Kulkarni", "Design lead"], ["Abhishek Mehta", "Design lead"], ["Harsh Nair", "Data analyst"], ["Sanya Singh", "Backend engineer"],
  ["Sneha Pillai", "Enterprise AE"], ["Yash Menon", "Enterprise AE"], ["Aishwarya Mehta", "Enterprise AE"], ["Nikhil Das", "Design lead"],
  ["Asha Verma", "Backend engineer"], ["Rohan Iyer", "Backend engineer"], ["Meghna Rao", "Product manager"], ["Kunal Shah", "Product manager"],
  ["Tanvi Joshi", "Data scientist"], ["Vikram Sethi", "Sales head"], ["Pooja Reddy", "Data analyst"], ["Arnav Gupta", "Backend engineer"],
  ["Divya Krishnan", "Design lead"], ["Siddharth Bose", "Data scientist"], ["Ritika Malhotra", "Product manager"], ["Imran Qureshi", "Sales head"],
];
const CAMPAIGN_ID: Readonly<Record<string, string>> = {
  "Design lead": "c-design", "Data analyst": "c-data", "Backend engineer": "c-backend", "Enterprise AE": "c-ae",
  "Product manager": "c-pm", "Data scientist": "c-ds", "Sales head": "c-sales",
};
const NOTES: Readonly<Record<string, readonly string[]>> = {
  connected: ["Interested, notice is 60 days", "Strong on systems, booked the tech round", "Wants a remote option", "Expects 30% over current", "Happy to talk to the hiring manager"],
  voicemail: ["Left a voicemail with the role summary", "Left a voicemail, will try again tomorrow"],
  no_answer: ["", ""],
  call_back: ["Call back after 6pm", "Asked to be called back Thursday evening"],
};

/** A number between 0 and 1 that is the same for the same words. */
function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100000) / 100000;
}

function daysOf(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from.slice(0, 10)}T12:00:00`);
  const end = new Date(`${to.slice(0, 10)}T12:00:00`);
  const today = new Date();
  while (d <= end && d <= today && out.length < 400) { out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`); d.setDate(d.getDate() + 1); }
  return out;
}

/** The calls a person placed in the period, as many as the page's figures say and with the same outcomes, newest first. */
export function sampleCalls(who: string, name: string, range: { from: string; to: string }, c: CallsFull | null): CallRow[] {
  if (!c || c.totals.placed === 0) return [];
  const days = daysOf(range.from, range.to);
  if (days.length === 0) return [];
  const outcomes = c.outcomes.flatMap((o) => Array.from({ length: o.n }, () => o.outcome as CallOutcome));
  const now = Date.now();
  const rows = outcomes.map((outcome, i): CallRow => {
    const s = `${who}-${i}`;
    const day = days[Math.floor(unit(`${s}d`) * days.length)]!;
    const at = new Date(`${day}T09:30:00`);
    at.setMinutes(at.getMinutes() + Math.floor(unit(`${s}t`) * 660));
    if (at.getTime() > now) at.setTime(now - Math.floor(unit(`${s}n`) * 3_600_000));
    const [person, role] = PEOPLE[Math.floor(unit(`${s}p`) * PEOPLE.length)]!;
    const notes = NOTES[outcome] ?? [""];
    const seconds = outcome === "connected" ? 40 + Math.floor(unit(`${s}l`) * 1100) : outcome === "voicemail" ? 20 + Math.floor(unit(`${s}l`) * 40) : null;
    const digits = `9${String(Math.floor(unit(`${s}pa`) * 10000)).padStart(4, "0")}${String(Math.floor(unit(`${s}pb`) * 100000)).padStart(5, "0")}`;
    return {
      id: `sample-${s}`, at: at.toISOString(), durationSeconds: seconds, direction: "outbound", outcome, outcomeText: null,
      phone: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      candidate: { id: `p-${person.toLowerCase().replace(/\s+/g, "-")}`, name: person, title: role, company: null },
      caller: { id: who, name, mine: false },
      campaign: { id: CAMPAIGN_ID[role] ?? "c-backend", name: role, client: null },
      summary: notes[Math.floor(unit(`${s}x`) * notes.length)] || null, preview: null, summaryState: "none",
      hasRecording: outcome === "connected" && unit(`${s}r`) > 0.4, hasTranscript: false,
    };
  });
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
