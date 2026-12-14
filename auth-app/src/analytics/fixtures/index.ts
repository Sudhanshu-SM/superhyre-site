import type {
  ActivityPage, CallsFull, Envelope, Ladder, MovesPage, OutreachAnalytics, OutreachExtras, PersonAnalytics, PersonRowFull,
  PersonWeeklyFull, Ratio, RecruitersFull, SummaryAnalytics, WaitingPerson, WorkItem,
} from "../../api/analytics";
import { periodDays, ymd, type Filters } from "../../analyticsFilters";
import { toRatio } from "../../analyticsView";
import { DEFAULT_THRESHOLDS } from "../terms";

/**
 * What the Analytics section shows without an API (design, demo, tests), shaped exactly as the server answers after
 * the wire layer (api/analyticsWire.ts). One busy month for a small agency of four: Arjun Mehta, Kavya Rao, Meera Nair
 * and Sana Iqbal (who joined this month).
 *
 * The harness flags, read from the page's own address (`?…` before the hash):
 *   ?empty=1           a workspace with no campaigns: the first-day state of every page
 *   7 days / Custom    "nothing in this period": the quiet state
 *   ?rows=60           sixty people on Recruiters, to see a long table
 *   ?failed=<part>     that part of the hub's read failed on the server (campaigns, sourcing, outreach, team, me, outcomes)
 */

const DAY = 86_400_000;
type Role = Envelope["viewer"]["role"];

function flag(name: string): string | null {
  return typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(name);
}
export const noCampaigns = (): boolean => flag("empty") === "1";
const back = (n: number) => ymd(new Date(Date.now() - n * DAY));
const ago = (days: number, hour = 11, minute = 0): string => {
  const d = new Date(Date.now() - days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const r = (n: number, of: number): Ratio => toRatio(n, of);

export function fxEnvelope(f: Filters, role: Role, quietPeriod: boolean): Envelope {
  const days = periodDays(f.period);
  const team = role === "owner" || role === "admin";
  const reason = noCampaigns() ? "no_campaigns" : quietPeriod ? "no_activity" : null;
  return {
    period: f.period.kind === "custom"
      ? (() => {
        const shift = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
        return { key: `${f.period.from}_${f.period.to}`, days, from: f.period.from, to: f.period.to, prevFrom: shift(f.period.from, -days), prevTo: shift(f.period.from, -1) };
      })()
      : { key: String(days), days, from: back(days - 1), to: back(0), prevFrom: back(days * 2 - 1), prevTo: back(days) },
    timeZone: "Asia/Kolkata",
    viewer: { role, userId: "me", seesTeam: team, canPickRecruiter: team, view: team ? "team" : f.view === "campaigns" ? "campaigns" : "mine", recruiterId: null },
    empty: reason !== null,
    emptyReason: reason,
  };
}

/** 7 days or a custom range is the quiet period of the fixtures. */
export const quietOf = (_f: Filters): boolean => noCampaigns();

/** A 30-day seed scaled to another period's length (rounded; the rates stay roughly the same). */
export function scaleSeed(s: Seed, f: Filters): Seed {
  const k = periodDays(f.period) / 30;
  if (k === 1) return s;
  const m = (n: number) => Math.round(n * k);
  return {
    ...s,
    emails: m(s.emails), replied: m(s.replied), calls: m(s.calls), connected: m(s.connected), talk: m(s.talk), conv: m(s.conv),
    shortlisted: m(s.shortlisted), contacted: m(s.contacted), interviews: m(s.interviews), booked: m(s.booked), offers: m(s.offers),
    hires: m(s.hires), rejected: m(s.rejected),
    prev: Object.fromEntries(Object.entries(s.prev).map(([key, v]) => [key, m(v)])) as Seed["prev"],
  };
}

const failedPart = (part: string) => flag("failed") === part;

/* ── people ── */

export const PEOPLE = [
  { userId: "u-arjun", name: "Arjun Mehta", role: "recruiter", joinedAt: "2026-03-04" },
  { userId: "u-kavya", name: "Kavya Rao", role: "recruiter", joinedAt: "2025-11-17" },
  { userId: "u-meera", name: "Meera Nair", role: "admin", joinedAt: "2026-03-09" },
  { userId: "u-sana", name: "Sana Iqbal", role: "recruiter", joinedAt: back(12) },
  { userId: "u-ishita", name: "Ishita Bose", role: "recruiter", joinedAt: "2026-05-20" },
  { userId: "u-farhan", name: "Farhan Qureshi", role: "recruiter", joinedAt: "2026-07-01" },
  { userId: "u-nikhil", name: "Nikhil Joshi", role: "owner", joinedAt: "2025-09-02" },
] as const;

/** People found by searches each person started: this period and the one before (sample data). */
export const SOURCED: Readonly<Record<string, readonly [number, number]>> = {
  "u-arjun": [64, 51], "u-kavya": [38, 42], "u-meera": [112, 86], "u-sana": [9, 0], "u-ishita": [57, 40], "u-farhan": [23, 31], "u-nikhil": [6, 10],
};

export type Seed = {
  emails: number; replied: number; calls: number; connected: number; talk: number; conv: number;
  shortlisted: number; contacted: number; interviews: number; booked: number; offers: number; hires: number; rejected: number;
  due: number; onTime: number; overdue: number; load: [number, number, number]; waiting: number;
  prev: { emails: number; replies: number; calls: number; talk: number; shortlisted: number; interviews: number; hires: number; contacted: number; offers: number };
  weekly: number[]; weeklyPrev: number[]; gaps: [number, number];
};

export const SEEDS: Record<string, Seed> = {
  "u-arjun": {
    emails: 9, replied: 2, calls: 12, connected: 6, talk: 2460, conv: 4, shortlisted: 9, contacted: 7, interviews: 1, booked: 1, offers: 0, hires: 0, rejected: 3,
    due: 4, onTime: 3, overdue: 1, load: [8, 4, 2], waiting: 3,
    prev: { emails: 7, replies: 0, calls: 10, talk: 1900, shortlisted: 6, interviews: 0, hires: 0, contacted: 5, offers: 0 },
    weekly: [0, 1, 0, 0, 0], weeklyPrev: [0, 0, 0, 0, 0], gaps: [2, 1],
  },
  "u-kavya": {
    emails: 11, replied: 3, calls: 6, connected: 4, talk: 1820, conv: 3, shortlisted: 3, contacted: 3, interviews: 1, booked: 0, offers: 1, hires: 1, rejected: 1,
    due: 3, onTime: 3, overdue: 0, load: [3, 2, 1], waiting: 0,
    prev: { emails: 10, replies: 3, calls: 5, talk: 1500, shortlisted: 4, interviews: 1, hires: 0, contacted: 3, offers: 0 },
    weekly: [0, 0, 1, 0, 0], weeklyPrev: [1, 0, 0, 0, 0], gaps: [0, 0],
  },
  "u-meera": {
    emails: 42, replied: 9, calls: 18, connected: 11, talk: 5160, conv: 8, shortlisted: 20, contacted: 14, interviews: 5, booked: 4, offers: 2, hires: 2, rejected: 9,
    due: 6, onTime: 5, overdue: 1, load: [12, 7, 3], waiting: 6,
    prev: { emails: 31, replies: 6, calls: 14, talk: 4100, shortlisted: 15, interviews: 3, hires: 1, contacted: 11, offers: 1 },
    weekly: [1, 2, 0, 2, 0], weeklyPrev: [0, 1, 1, 1, 0], gaps: [5, 1],
  },
  "u-sana": {
    emails: 0, replied: 0, calls: 0, connected: 0, talk: 0, conv: 0, shortlisted: 0, contacted: 0, interviews: 0, booked: 0, offers: 0, hires: 0, rejected: 0,
    due: 0, onTime: 0, overdue: 0, load: [1, 0, 0], waiting: 0,
    prev: { emails: 0, replies: 0, calls: 0, talk: 0, shortlisted: 0, interviews: 0, hires: 0, contacted: 0, offers: 0 },
    weekly: [0, 0, 0, 0, 0], weeklyPrev: [0, 0, 0, 0, 0], gaps: [0, 0],
  },
  "u-ishita": {
    emails: 26, replied: 8, calls: 31, connected: 17, talk: 4020, conv: 9, shortlisted: 14, contacted: 11, interviews: 3, booked: 2, offers: 1, hires: 1, rejected: 5,
    due: 5, onTime: 4, overdue: 1, load: [7, 5, 2], waiting: 2,
    prev: { emails: 22, replies: 5, calls: 24, talk: 3300, shortlisted: 10, interviews: 2, hires: 0, contacted: 8, offers: 0 },
    weekly: [1, 0, 1, 1, 0], weeklyPrev: [0, 1, 0, 1, 0], gaps: [1, 0],
  },
  "u-farhan": {
    emails: 14, replied: 2, calls: 22, connected: 9, talk: 2100, conv: 5, shortlisted: 6, contacted: 5, interviews: 1, booked: 1, offers: 0, hires: 0, rejected: 4,
    due: 4, onTime: 2, overdue: 2, load: [4, 3, 1], waiting: 4,
    prev: { emails: 18, replies: 4, calls: 25, talk: 2600, shortlisted: 9, interviews: 2, hires: 1, contacted: 7, offers: 1 },
    weekly: [0, 0, 1, 0, 0], weeklyPrev: [1, 0, 0, 1, 0], gaps: [3, 2],
  },
  "u-nikhil": {
    emails: 5, replied: 2, calls: 3, connected: 2, talk: 900, conv: 2, shortlisted: 2, contacted: 2, interviews: 0, booked: 1, offers: 0, hires: 0, rejected: 1,
    due: 1, onTime: 1, overdue: 0, load: [2, 1, 0], waiting: 0,
    prev: { emails: 8, replies: 3, calls: 4, talk: 1200, shortlisted: 3, interviews: 1, hires: 0, contacted: 3, offers: 0 },
    weekly: [0, 0, 0, 0, 0], weeklyPrev: [0, 0, 1, 0, 0], gaps: [0, 0],
  },
};

export const CAMPAIGNS = [
  { campaignId: "c-backend", name: "Backend engineer", client: "Zeta Works", target: 5, hired: 3, owner: "u-meera" },
  { campaignId: "c-design", name: "Design lead", client: "Nimbus", target: 3, hired: 1, owner: "u-arjun" },
  { campaignId: "c-sales", name: "Sales head", client: "Orbit Foods", target: 2, hired: 0, owner: "u-kavya" },
  { campaignId: "c-data", name: "Data analyst", client: "Zeta Works", target: 2, hired: 0, owner: "u-arjun" },
  { campaignId: "c-pm", name: "Product manager", client: "Tessera", target: 2, hired: 1, owner: "u-ishita" },
  { campaignId: "c-ae", name: "Enterprise AE", client: "Lumen Health", target: 3, hired: 0, owner: "u-farhan" },
  { campaignId: "c-ds", name: "Data scientist", client: "Nimbus", target: 1, hired: 0, owner: "u-ishita" },
] as const;

const weekStarts = (n: number, offsetDays = 0): string[] => Array.from({ length: n }, (_, i) => back(offsetDays + (n - 1 - i) * 7));

function personRow(p: (typeof PEOPLE)[number] | { userId: string; name: string; role: string; joinedAt: string }, seedIn: Seed, zero: boolean, f?: Filters): PersonRowFull {
  const seed = f ? scaleSeed(seedIn, f) : seedIn;
  const k = f ? periodDays(f.period) / 30 : 1;
  const s = zero ? { ...SEEDS["u-sana"]!, load: seed.load, waiting: seed.waiting, overdue: seed.overdue } : seed;
  const starts = weekStarts(5);
  const before = weekStarts(5, 35);
  const owned = CAMPAIGNS.filter((c) => c.owner === p.userId);
  const ON: Readonly<Record<string, readonly string[]>> = {
    "u-meera": ["c-design", "c-sales", "c-pm"], "u-ishita": ["c-backend"], "u-farhan": ["c-sales"], "u-nikhil": ["c-backend", "c-pm", "c-ae"],
  };
  const on = CAMPAIGNS.filter((c) => c.owner !== p.userId && (ON[p.userId] ?? ["c-backend"]).includes(c.campaignId));
  const ref = (c: (typeof CAMPAIGNS)[number]) => ({
    campaignId: c.campaignId,
    name: c.name,
    health: c.campaignId === "c-sales" ? { word: "quiet" as const, days: 9 } : c.campaignId === "c-data" ? { word: "thin" as const } : { word: "moving" as const },
    progress: { hired: c.hired, target: c.target },
  });
  return {
    userId: p.userId,
    name: p.name,
    role: p.role,
    former: false,
    active: s.emails + s.calls + s.shortlisted > 0,
    emails: { sent: s.emails, replied: s.replied, reply: r(s.replied, s.emails) },
    calls: { placed: s.calls, connected: s.connected, talkSeconds: s.talk, connect: r(s.connected, s.calls) },
    moves: { shortlisted: s.shortlisted, interviews: s.interviews, hires: s.hires },
    tasks: { due: s.due, onTime: s.onTime, overdue: s.overdue },
    load: { inProgress: s.load[0] + s.load[1] + s.load[2], waiting: s.waiting, campaigns: owned.length + on.length },
    prev: {
      emailsSent: s.prev.emails, replies: s.prev.replies, callsPlaced: s.prev.calls, talkSeconds: s.prev.talk,
      shortlisted: s.prev.shortlisted, interviews: s.prev.interviews, hires: s.prev.hires,
    },
    contacted: s.contacted,
    offers: s.offers,
    rejected: s.rejected,
    meetingsBooked: s.booked,
    conversations: s.conv,
    loadByStage: { shortlisted: s.load[0], outreach: s.load[1], interviewing: s.load[2] },
    campaigns: { owned: owned.map(ref), on: on.map(ref) },
    unseen: null,
    gaps: { noFollowUp: s.gaps[0], unanswered: s.gaps[1] },
    joinedAt: p.joinedAt,
    teamIds: p.userId === "u-sana" || p.userId === "u-arjun" ? ["t-tech"] : ["t-sales"],
    weekly: starts.map((start, i) => ({ start, interviews: s.weekly[i] ?? 0 })),
    weeklyPrev: before.map((start, i) => ({ start, interviews: s.weeklyPrev[i] ?? 0 })),
    prevExtra: { contacted: s.prev.contacted, offers: s.prev.offers, rejected: 0, meetingsBooked: 0, conversations: 0 },
    sourced: zero ? 0 : Math.round((SOURCED[p.userId]?.[0] ?? 30) * k),
    sourcedPrev: Math.round((SOURCED[p.userId]?.[1] ?? 24) * k),
  };
}

/** Everyone, in name order; `?rows=60` adds made-up teammates so a long table can be seen. */
function everyone(zero: boolean, f?: Filters): PersonRowFull[] {
  const rows = PEOPLE.map((p) => personRow(p, SEEDS[p.userId]!, zero, f));
  const extra = Number(flag("rows") ?? 0);
  if (extra > rows.length) {
    const first = ["Asha", "Rohan", "Neha", "Imran", "Dev", "Priya", "Kabir", "Isha", "Tara", "Vikram"];
    const last = ["Verma", "Das", "Kulkarni", "Shaikh", "Anand", "Sen", "Bose", "Pillai", "Ghosh", "Rao"];
    for (let i = rows.length; i < Math.min(200, extra); i++) {
      const base = SEEDS[PEOPLE[i % 3]!.userId]!;
      rows.push(personRow({ userId: `u-x${i}`, name: `${first[i % 10]} ${last[(i * 7) % 10]}`, role: "recruiter", joinedAt: "2026-01-12" }, base, zero, f));
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

const waitingLongest = (owner?: string): WaitingPerson[] => [
  { campaignCandidateId: "cc-1", candidateId: "p-asha", campaignId: "c-backend", name: "Asha Verma", campaign: "Backend engineer", stage: "outreach", step: "waiting for a reply", days: 19, pastThreshold: true, ownerName: "Meera Nair" },
  { campaignCandidateId: "cc-2", candidateId: "p-rohan", campaignId: "c-design", name: "Rohan Das", campaign: "Design lead", stage: "shortlisted", step: null, days: 12, pastThreshold: true, ownerName: "Arjun Mehta" },
  { campaignCandidateId: "cc-3", candidateId: "p-neha", campaignId: "c-backend", name: "Neha Kulkarni", campaign: "Backend engineer", stage: "interviewing", step: null, days: 9, pastThreshold: false, ownerName: "Meera Nair" },
].filter((w) => !owner || w.ownerName === owner);

const ladderOf = (rows: readonly PersonRowFull[]): Ladder => {
  const sum = (f: (p: PersonRowFull) => number) => rows.reduce((s, p) => s + f(p), 0);
  return {
    touches: { n: sum((p) => p.emails.sent + p.calls.placed), prev: sum((p) => (p.prev?.emailsSent ?? 0) + (p.prev?.callsPlaced ?? 0)) },
    answered: { n: sum((p) => p.emails.replied + p.calls.connected), prev: sum((p) => (p.prev?.replies ?? 0) + Math.round((p.prev?.callsPlaced ?? 0) * 0.5)) },
    interviews: { n: sum((p) => p.moves.interviews), prev: sum((p) => p.prev?.interviews ?? 0) },
    hires: { n: sum((p) => p.moves.hires), prev: sum((p) => p.prev?.hires ?? 0) },
  };
};

/* ── the hub ── */

export function summaryFixture(f: Filters, role: Role = "admin"): SummaryAnalytics {
  const zero = quietOf(f);
  const base = fxEnvelope(f, role, zero);
  const team = role === "owner" || role === "admin";
  const people = everyone(zero, f);
  const me = people.find((p) => p.userId === "u-meera")!;
  const weeks = weekStarts(5);
  return {
    ...base,
    thresholds: DEFAULT_THRESHOLDS,
    asOf: new Date().toISOString(),
    outcomes: failedPart("outcomes") ? { failed: true } : zero
      ? { hires: { n: 0, prev: 1, planned: noCampaigns() ? 0 : 12 }, interviews: { n: 0, prev: 2 }, replies: { n: 0, prev: 4, contacted: 0 } }
      : { hires: { n: 3, prev: 1, planned: 12 }, interviews: { n: 9, prev: 6 }, replies: { n: 14, prev: 10, contacted: 52 } },
    lookAt: zero ? [] : [
      { kind: "quiet_campaign", count: 1, text: "1 campaign quiet for over a week", campaignId: "c-sales", href: "#/analytics/campaigns?at=health" },
      { kind: "waiting", count: 5, text: "5 people waiting more than a week", campaignId: null, href: "#/analytics/campaigns?at=waiting" },
      { kind: "no_follow_up", count: 11, text: "11 emails with no follow-up", campaignId: null, href: "#/analytics/outreach?at=gaps" },
    ],
    campaigns: failedPart("campaigns") ? { failed: true } : {
      active: noCampaigns() ? 0 : 4,
      opened: zero ? 0 : 1,
      quiet: zero ? 0 : 1,
      waiting: zero ? 0 : 12,
      daysToFirstHire: zero ? { days: null, n: 0 } : { days: 18, n: 4 },
      funnel: {
        cohort: { from: base.period.from, to: base.period.to },
        steps: [
          { id: "found", label: "Found", n: zero ? 0 : 80 },
          { id: "shortlisted", label: "On shortlist", n: zero ? 0 : 41 },
          { id: "contacted", label: "Contacted", n: zero ? 0 : 30 },
          { id: "replied", label: "Replied", n: zero ? 0 : 12 },
          { id: "interviewing", label: "Interviewing", n: zero ? 0 : 7 },
          { id: "hired", label: "Hired", n: zero ? 0 : 3 },
        ],
        rates: zero ? [] : [
          { id: "shortlisted", label: "On shortlist", ...r(41, 80) },
          { id: "contacted", label: "Contacted", ...r(30, 41) },
          { id: "replied", label: "Replied", ...r(12, 30) },
          { id: "interviewing", label: "Interviewing", ...r(7, 12) },
          { id: "hired", label: "Hired", ...r(3, 7) },
        ],
      },
      list: zero ? [] : [
        { campaignId: "c-be", name: "Backend Engineer", client: "Northwind Payments", found: 64, inProgress: 18, hired: 1, target: 2, health: { word: "moving" } },
        { campaignId: "c-sales", name: "Enterprise AE", client: "Lumen Health", found: 41, inProgress: 9, hired: 0, target: 3, health: { word: "quiet", days: 9 } },
        { campaignId: "c-pm", name: "Product Manager", client: "Tessera", found: 52, inProgress: 12, hired: 2, target: 2, health: { word: "filled" } },
        { campaignId: "c-ds", name: "Data Scientist", client: null, found: 17, inProgress: 4, hired: 0, target: 1, health: { word: "thin" } },
      ],
    },
    sourcing: failedPart("sourcing") ? { failed: true } : {
      found: zero ? { n: 0, prev: 174 } : { n: 212, prev: 174 },
      bySource: zero ? [] : [
        { source: "ours", label: "our DB", found: 96 },
        { source: "db1", label: "DB-1", found: 61 },
        { source: "db2", label: "DB-2", found: 35 },
        { source: "other", label: "Other", found: 20 },
      ],
      shortlisted: zero ? r(0, 0) : r(41, 154),
      automated: { found: zero ? 0 : 81, kept: true },
      bought: team ? (zero ? 0 : 96) : null,
      daily: Array.from({ length: 14 }, (_, i) => ({ day: new Date(Date.now() - (13 - i) * 86_400_000).toISOString().slice(0, 10), found: zero ? 0 : [12, 18, 9, 22, 15, 4, 3, 19, 25, 14, 21, 17, 6, 11][i]! })),
    },
    outreach: failedPart("outreach") ? { failed: true } : {
      all: zero
        ? { sent: 0, answered: 0, answer: r(0, 0), previous: { sent: 84, answered: 24 } }
        : { sent: 118, answered: 37, answer: r(37, 118), previous: { sent: 104, answered: 29 } },
      channels: {
        email: zero ? { sent: 0, answered: 0, answer: r(0, 0) } : { sent: 62, answered: 13, answer: r(13, 62) },
        calls: zero ? { sent: 0, answered: 0, answer: r(0, 0) } : { sent: 36, answered: 21, answer: r(21, 36) },
        whatsapp: { connected: false },
      },
      weekly: zero ? [] : weeks.map((start, i) => ({
        start,
        email: { sent: [10, 16, 12, 18, 6][i]!, answered: [2, 4, 2, 4, 1][i]! },
        calls: { sent: [5, 9, 7, 11, 4][i]!, answered: [3, 5, 4, 7, 2][i]! },
        whatsapp: null,
      })),
      timeToFirstReply: zero ? { hours: null, n: 0 } : { hours: 6, n: 14 },
      waiting: zero ? 0 : 23,
    },
    team: !team ? null : failedPart("team") ? { failed: true } : {
      active: zero ? 0 : 3,
      ladder: ladderOf(people),
      load: people.reduce((s, p) => s + p.load.inProgress, 0),
      waiting: people.reduce((s, p) => s + p.load.waiting, 0),
      wins: zero ? [] : people.filter((p) => p.moves.interviews > 0).map((p) => ({ userId: p.userId!, name: p.name })),
    },
    me: team ? null : failedPart("me") ? { failed: true } : {
      shortlisted: { n: zero ? 0 : me.moves.shortlisted, prev: me.prev!.shortlisted },
      interviews: { n: zero ? 0 : me.moves.interviews, prev: me.prev!.interviews },
      hires: { n: zero ? 0 : me.moves.hires, prev: me.prev!.hires },
      ladder: ladderOf([me]),
      waitingLongest: waitingLongest("Meera Nair").map((w) => ({ name: w.name, days: w.days, campaignCandidateId: w.campaignCandidateId, candidateId: w.candidateId })),
    },
  };
}

/* ── Recruiters ── */

export function recruitersFixture(f: Filters, role: Role = "admin"): RecruitersFull {
  const zero = quietOf(f);
  const team = role === "owner" || role === "admin";
  const people = everyone(zero, f);
  return {
    ...fxEnvelope(f, role, zero),
    thresholds: DEFAULT_THRESHOLDS,
    people: team ? people : null,
    me: team ? null : people.find((p) => p.userId === "u-meera") ?? null,
    typical: null,
    waitingLongest: waitingLongest(),
    teams: [
      { teamId: "t-tech", name: "Tech hiring", members: 2, shortlisted: zero ? 0 : 9, interviews: zero ? 0 : 1, hires: 0 },
      { teamId: "t-sales", name: "Sales and design", members: 2, shortlisted: zero ? 0 : 23, interviews: zero ? 0 : 6, hires: zero ? 0 : 3 },
    ],
  };
}

/* ── a person's page ── */

/** The fixture person behind an id: "me" (My work) is Meera; an unknown id is Meera too, so every link opens something. */
export function personOfId(userId: string | null): (typeof PEOPLE)[number] {
  return PEOPLE.find((p) => p.userId === userId) ?? PEOPLE[2];
}

export function personFixture(userId: string | null, f: Filters, role: Role = "admin", mine = false): PersonAnalytics {
  const zero = quietOf(f);
  const p = personOfId(userId);
  const stats = personRow(p, SEEDS[p.userId]!, zero, f);
  const s = zero ? SEEDS["u-sana"]! : scaleSeed(SEEDS[p.userId]!, f);
  const theirs = CAMPAIGNS.filter((c) => c.owner === p.userId || c.campaignId === "c-backend");
  return {
    ...fxEnvelope(f, role, zero),
    thresholds: DEFAULT_THRESHOLDS,
    person: { userId: p.userId, name: p.name, role: p.role, joinedAt: p.joinedAt, former: false, teams: [{ teamId: "t-sales", name: "Sales and design" }] },
    stats,
    typical: mine && role === "recruiter" ? { ...stats, emails: { sent: 20, replied: 4, reply: r(4, 20) }, calls: { placed: 10, connected: 5, talkSeconds: 2000, connect: r(5, 10) } } : null,
    moves: {
      shortlisted: s.shortlisted, contacted: s.contacted, interviews: s.interviews, offers: s.offers, hires: s.hires, rejected: s.rejected,
      meetingsBooked: s.booked, sentToClient: null, clientApproved: null,
      reviewsOnTheirPeople: zero ? null : { looked: 3, approved: 2 },
    },
    meetings: zero ? [] : [
      { at: ago(-2, 11), name: "Dev Anand", campaign: "Backend engineer", campaignCandidateId: "cc-9" },
      { at: ago(3, 15, 30), name: "Neha Kulkarni", campaign: "Backend engineer", campaignCandidateId: "cc-3" },
    ].slice(0, Math.min(2, s.booked)),
    sourcing: null,
    loadByStage: stats.loadByStage!,
    waitingLongest: waitingLongest(p.name),
    tasks: {
      due: s.due, onTime: s.onTime, overdue: s.overdue,
      open: s.overdue > 0 || s.due > s.onTime ? [{ taskId: "t-1", title: "Reply to Imran Shaikh", dueAt: ago(-1, 17) }] : [],
    },
    campaigns: theirs.map((c) => ({
      campaignId: c.campaignId,
      name: c.name,
      client: c.client,
      role: c.owner === p.userId ? "owner" as const : "member" as const,
      progress: { hired: c.hired, target: c.target },
      inProgress: c.campaignId === "c-backend" ? 22 : 4,
      health: c.campaignId === "c-sales" ? { word: "quiet" as const, days: 9 } : { word: "moving" as const },
      mine: { shortlisted: zero ? 0 : 6, emails: zero ? 0 : 14, calls: zero ? 0 : 5, interviews: zero ? 0 : 1, hires: zero ? 0 : c.campaignId === "c-backend" ? 1 : 0 },
    })),
  };
}

export function personWeeklyFixture(userId: string | null, f: Filters): PersonWeeklyFull {
  const zero = quietOf(f);
  const p = personOfId(userId);
  const days = periodDays(f.period);
  const grain = days <= 14 ? "day" : "week";
  const n = grain === "day" ? days : Math.ceil(days / 7);
  const step = grain === "day" ? 1 : 7;
  const shape = [3, 5, 2, 7, 4, 6, 3, 5, 2, 4, 6, 3, 5];
  const point = (i: number, k: number) => ({
    start: back((n - 1 - i) * step + k),
    emails: zero ? 0 : (shape[i % shape.length]! * (p.userId === "u-sana" ? 0 : 2)),
    calls: zero ? 0 : shape[(i + 2) % shape.length]! - (p.userId === "u-sana" ? shape[(i + 2) % shape.length]! : 1),
    interviews: zero ? 0 : (SEEDS[p.userId]!.weekly[i % 5] ?? 0),
    hires: zero ? 0 : i === n - 2 && SEEDS[p.userId]!.hires > 0 ? 1 : 0,
  });
  return {
    ...fxEnvelope(f, "admin", zero),
    userId: p.userId,
    name: p.name,
    grain,
    points: Array.from({ length: n }, (_, i) => point(i, 0)),
    previous: Array.from({ length: n }, (_, i) => ({ ...point((i + 3) % n, n * step), interviews: SEEDS[p.userId]!.weeklyPrev[i % 5] ?? 0 })),
  };
}

export function callsFixture(userId: string | null, f: Filters): CallsFull {
  const zero = quietOf(f);
  const s = SEEDS[personOfId(userId).userId]!;
  const placed = zero ? 0 : s.calls;
  const connected = zero ? 0 : s.connected;
  const cells: CallsFull["byWeekHour"] = [];
  if (placed >= 30) {
    for (let dow = 1; dow <= 5; dow++) for (let hour = 9; hour <= 19; hour++) cells.push({ dow, hour, placed: (dow + hour) % 4 + 2, connected: hour >= 15 && hour <= 17 ? 3 : 1 });
  }
  return {
    ...fxEnvelope(f, "admin", zero),
    totals: { placed, connected, connect: r(connected, placed), talkSeconds: zero ? 0 : s.talk, avgSeconds: connected ? Math.round(s.talk / connected) : null, previous: { placed: s.prev.calls, connected: Math.round(s.prev.calls / 2) } },
    outcomes: placed === 0 ? [] : [
      { outcome: "connected", n: connected },
      { outcome: "no_answer", n: Math.ceil((placed - connected) / 2) },
      { outcome: "voicemail", n: Math.floor((placed - connected) / 2) },
    ].filter((o) => o.n > 0),
    byCampaign: [],
    byPerson: null,
    bestHour: null,
    records: { withRecording: Math.round(connected / 2), withSummary: connected },
    daily: [],
    conversations: zero ? 0 : s.conv,
    medianSeconds: connected >= 3 ? 470 : null,
    lengths: placed === 0 ? [] : [{ id: "under_1", n: connected - s.conv }, { id: "m1_5", n: Math.ceil(s.conv / 2) }, { id: "m5_15", n: Math.floor(s.conv / 2) }, { id: "over_15", n: 0 }],
    byWeekHour: cells,
  };
}

export function outreachFixture(userId: string | null, f: Filters): OutreachAnalytics & OutreachExtras {
  const zero = quietOf(f);
  const s = SEEDS[personOfId(userId).userId]!;
  const sent = zero ? 0 : s.emails;
  const replied = zero ? 0 : s.replied;
  const days = periodDays(f.period);
  return {
    days,
    totals: { drafted: 0, sent, replied, noReply: Math.max(0, sent - replied - 11), bounced: 0, awaiting: zero ? 0 : Math.min(11, sent - replied), failedToSend: 0, medianHoursToReply: replied ? 6 : null, replyRate: sent ? replied / sent : null },
    byCampaign: [],
    byTouch: sent === 0 ? [] : [
      { touch: "first", sent: Math.round(sent * 0.7), replied: Math.max(0, replied - 2), replyRate: null },
      { touch: "second", sent: Math.round(sent * 0.2), replied: Math.min(2, replied), replyRate: null },
      { touch: "later", sent: sent - Math.round(sent * 0.7) - Math.round(sent * 0.2), replied: 0, replyRate: null },
    ],
    byHour: [],
    stalls: { draftsWaiting: 0, unlogged: 0 },
    ...fxEnvelope(f, "admin", zero),
    reply: r(replied, sent),
    timeToReply: replied >= 3 ? { hours: 6, n: replied } : { hours: null, n: replied },
    waiting: zero ? 0 : Math.min(11, sent - replied),
    showByHour: false,
    hub: null,
  };
}

const MOVES: Array<[string, string, string, string | null, string, string | null]> = [
  ["Asha Verma", "Backend engineer", "c-backend", "outreach", "interviewing", null],
  ["Dev Anand", "Backend engineer", "c-backend", "interviewing", "hired", null],
  ["Priya Sen", "Design lead", "c-design", "shortlisted", "passed", "Notice period too long"],
  ["Imran Shaikh", "Backend engineer", "c-backend", "shortlisted", "outreach", null],
  ["Kabir Bose", "Sales head", "c-sales", null, "shortlisted", null],
  ["Isha Pillai", "Backend engineer", "c-backend", null, "shortlisted", null],
];

export function movesFixture(userId: string | null, f: Filters): MovesPage {
  if (quietOf(f) || personOfId(userId).userId === "u-sana") return { moves: [], nextCursor: null };
  return {
    moves: MOVES.map(([name, campaign, campaignId, from, to, reason], i) => ({
      at: ago(Math.floor(i / 2) + 1, 16 - i), campaignCandidateId: `cc-m${i}`, candidateId: `p-m${i}`, name, campaignId, campaign, from, to, step: null, reason,
    })),
    nextCursor: null,
  };
}

const item = (o: Partial<WorkItem> & Pick<WorkItem, "kind">): WorkItem => ({
  at: null, name: null, campaign: null, campaignId: null, campaignCandidateId: null, callId: null, seconds: null, outcome: null,
  hasRecording: false, to: null, count: 1, startsAt: null, title: null, ...o,
});

export function activityFixture(userId: string | null, f: Filters): ActivityPage {
  if (quietOf(f) || personOfId(userId).userId === "u-sana") return { days: [], nextCursor: null };
  return {
    days: [
      {
        day: back(1),
        items: [
          item({ kind: "call", at: ago(1, 16, 20), name: "Asha Verma", campaign: "Backend engineer", campaignId: "c-backend", callId: "call-1", seconds: 552, outcome: "connected", hasRecording: true }),
          item({ kind: "move", name: "Asha Verma", campaign: "Backend engineer", campaignId: "c-backend", campaignCandidateId: "cc-1", to: "Interviewing" }),
          item({ kind: "emails", campaign: "Backend engineer", campaignId: "c-backend", count: 6 }),
          item({ kind: "meeting", at: ago(1, 12), name: "Dev Anand", campaign: "Backend engineer", campaignCandidateId: "cc-9", startsAt: ago(-2, 11) }),
        ],
      },
      {
        day: back(2),
        items: [
          item({ kind: "move", name: "Dev Anand", campaign: "Backend engineer", campaignId: "c-backend", campaignCandidateId: "cc-9", to: "Hired" }),
          item({ kind: "shortlist", campaign: "Design lead", campaignId: "c-design", count: 4 }),
          item({ kind: "task", title: "Send JD to Asha Verma" }),
        ],
      },
      {
        day: back(4),
        items: [
          item({ kind: "reply", name: "Neha Kulkarni", campaign: "Backend engineer", campaignCandidateId: "cc-3" }),
          item({ kind: "note", name: "Rohan Das", campaign: "Design lead", campaignCandidateId: "cc-2" }),
        ],
      },
    ],
    nextCursor: null,
  };
}
