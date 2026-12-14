import type { CampaignStats, CampaignsAnalytics, Envelope, OutreachAnalytics, OutreachExtras, OutreachHub } from "../../api/analytics";
import type { CampaignReport, SourcingPage } from "../../api/analyticsPages";
import { periodDays, ymd, type Filters } from "../../analyticsFilters";
import { toRatio } from "../../analyticsView";
import type { PersonAnalytics, SummaryAnalytics } from "../../api/analytics";
import { CAMPAIGNS, fxEnvelope, noCampaigns, PEOPLE, SEEDS, SOURCED, personFixture, summaryFixture } from "./index";

/**
 * The sample world behind the Campaigns, one campaign's, Outreach and Sourcing pages: who worked on which campaign and
 * how much, so every page adds up to the same totals (a person's emails here are the emails on their Recruiters row,
 * split over their campaigns). A 30-day period is the seed; another period scales it; the campaign, client and
 * recruiter filters narrow it, so the sample answers the filter bar the way the server does.
 */

type Role = Envelope["viewer"]["role"];
const DAY = 86_400_000;
const back = (n: number) => ymd(new Date(Date.now() - n * DAY));
const r = toRatio;

/** Who works on which campaign, and how their effort splits (weights). */
const ON: Readonly<Record<string, ReadonlyArray<readonly [string, number]>>> = {
  "u-meera": [["c-backend", 5], ["c-pm", 1], ["c-data", 1]],
  "u-arjun": [["c-design", 3], ["c-data", 2], ["c-backend", 1]],
  "u-kavya": [["c-sales", 3], ["c-ae", 1]],
  "u-ishita": [["c-pm", 3], ["c-ds", 2], ["c-design", 1]],
  "u-farhan": [["c-ae", 3], ["c-sales", 1]],
  "u-sana": [["c-backend", 1]],
  "u-nikhil": [["c-sales", 1], ["c-design", 1], ["c-pm", 1]],
};
/** WhatsApp, sent and replied, per person over 30 days. */
const WHATSAPP: Readonly<Record<string, readonly [number, number]>> = {
  "u-meera": [28, 12], "u-arjun": [14, 5], "u-kavya": [9, 4], "u-ishita": [22, 9], "u-farhan": [17, 6], "u-sana": [0, 0], "u-nikhil": [3, 1],
};
const OPENED: Readonly<Record<string, number>> = { "c-backend": 41, "c-design": 33, "c-sales": 58, "c-data": 19, "c-pm": 64, "c-ae": 27, "c-ds": 12 };
const QUIET: Readonly<Record<string, number>> = { "c-sales": 9 };
const CLOSED = [{ campaignId: "c-fin", name: "Finance controller", client: "Orbit Foods", target: 1, hired: 1, owner: "u-kavya", opened: 96, closed: 21 }] as const;

export type Cell = {
  userId: string; campaignId: string;
  sourced: number; shortlisted: number; emails: number; replied: number; calls: number; connected: number; talk: number;
  wa: number; waReplied: number; interviews: number; hires: number;
};

/** Splits a whole number over weights, the parts adding up to it exactly (largest remainder). */
export function split(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((t, w) => t + w, 0) || 1;
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((t, n) => t + n, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (let j = 0; left > 0 && j < order.length; j++, left--) out[order[j]![1]]! += 1;
  return out;
}

/** How much of the 30-day seed a period holds. */
export const scaleOf = (f: Filters): number => (noCampaigns() ? 0 : periodDays(f.period) / 30);

const CLIENT_ID = (name: string) => `cl-${name.toLowerCase().replace(/[^a-z]+/g, "-")}`;
const campaignOf = (id: string) => CAMPAIGNS.find((c) => c.campaignId === id);

/** Every (person, campaign) cell for a period, before or now, narrowed by the filters. */
export function cells(f: Filters, prev = false): Cell[] {
  const k = scaleOf(f);
  const out: Cell[] = [];
  for (const p of PEOPLE) {
    const s = SEEDS[p.userId]!;
    const on = ON[p.userId] ?? [];
    const w = on.map(([, x]) => x);
    const t = (n: number) => split(Math.round(n * k), w);
    const src = SOURCED[p.userId] ?? [0, 0];
    const wa = WHATSAPP[p.userId] ?? [0, 0];
    const v = prev
      ? { sourced: src[1], shortlisted: s.prev.shortlisted, emails: s.prev.emails, replied: s.prev.replies, calls: s.prev.calls, connected: Math.round(s.prev.calls / 2), talk: s.prev.talk, wa: Math.round(wa[0] * 0.7), waReplied: Math.round(wa[1] * 0.6), interviews: s.prev.interviews, hires: s.prev.hires }
      : { sourced: src[0], shortlisted: s.shortlisted, emails: s.emails, replied: s.replied, calls: s.calls, connected: s.connected, talk: s.talk, wa: wa[0], waReplied: wa[1], interviews: s.interviews, hires: s.hires };
    const parts = Object.fromEntries(Object.entries(v).map(([key, n]) => [key, t(n)])) as Record<keyof typeof v, number[]>;
    on.forEach(([campaignId], i) => {
      out.push({
        userId: p.userId, campaignId,
        sourced: parts.sourced[i]!, shortlisted: parts.shortlisted[i]!, emails: parts.emails[i]!, replied: parts.replied[i]!,
        calls: parts.calls[i]!, connected: parts.connected[i]!, talk: parts.talk[i]!, wa: parts.wa[i]!, waReplied: parts.waReplied[i]!,
        interviews: parts.interviews[i]!, hires: parts.hires[i]!,
      });
    });
  }
  return out.filter((c) =>
    (!f.campaignId || c.campaignId === f.campaignId)
    && (!f.userId || c.userId === f.userId)
    && (!f.clientId || CLIENT_ID(campaignOf(c.campaignId)?.client ?? "") === f.clientId));
}

const total = (cs: readonly Cell[], k: keyof Omit<Cell, "userId" | "campaignId">) => cs.reduce((t, c) => t + c[k], 0);

/** The time slots of a period: days up to 14 days, weeks after. */
export function slots(f: Filters): { grain: "day" | "week"; starts: string[] } {
  const days = periodDays(f.period);
  const end = f.period.kind === "custom" ? Math.max(0, Math.round((Date.now() - new Date(`${f.period.to}T12:00:00`).getTime()) / DAY)) : 0;
  if (days <= 14) return { grain: "day", starts: Array.from({ length: days }, (_, i) => back(end + days - 1 - i)) };
  const n = Math.ceil(days / 7);
  return { grain: "week", starts: Array.from({ length: n }, (_, i) => back(end + (n - 1 - i) * 7)) };
}
const SHAPE = [5, 8, 6, 9, 7, 4, 8, 6, 9, 5, 7, 8, 6];
/** A total spread over n slots with a fixed, lifelike shape. */
export const spread = (n: number, slotsN: number, offset = 0) => split(n, Array.from({ length: slotsN }, (_, i) => SHAPE[(i + offset) % SHAPE.length]!));

/* ── Campaigns ── */

function statsOf(f: Filters, id: string): CampaignStats {
  const c = campaignOf(id)!;
  const cs = cells(f).filter((x) => x.campaignId === id);
  const shortlisted = total(cs, "shortlisted");
  const owner = PEOPLE.find((p) => p.userId === c.owner);
  const quiet = QUIET[id];
  return {
    campaignId: id, name: c.name, status: "active", clientId: CLIENT_ID(c.client), client: c.client,
    ownerId: c.owner, ownerName: owner?.name ?? null, target: c.target,
    openedAt: `${back(OPENED[id] ?? 30)}T09:00:00Z`, closedAt: null,
    firstHireAt: c.hired > 0 ? `${back(Math.max(2, (OPENED[id] ?? 30) - 18))}T12:00:00Z` : null,
    lastActivityAt: `${back(quiet ?? 1)}T15:00:00Z`,
    found: total(cs, "sourced"), shortlisted, contacted: Math.round(shortlisted * 0.75),
    replied: Math.min(Math.round(shortlisted * 0.75), Math.max(total(cs, "interviews"), Math.round((total(cs, "replied") + total(cs, "waReplied")) * 0.45))), interviewed: total(cs, "interviews"), hired: c.hired,
    progress: { hired: c.hired, target: c.target, share: c.target ? c.hired / c.target : 0 },
    daysOpen: OPENED[id] ?? 30, daysToFirstHire: c.hired > 0 ? 18 : null, daysToFill: c.hired >= c.target ? 36 : null,
    quiet: !!quiet, quietDays: quiet ?? null, activeInPeriod: !quiet,
  };
}

export function campaignsPageFixture(f: Filters, role: Role = "admin"): CampaignsAnalytics {
  const env = fxEnvelope(f, role, noCampaigns());
  if (noCampaigns()) return { ...env, quietAfterDays: 7, campaigns: [], clients: [] };
  const open = CAMPAIGNS.map((c) => statsOf(f, c.campaignId))
    .filter((c) => (!f.campaignId || c.campaignId === f.campaignId) && (!f.clientId || c.clientId === f.clientId)
      && (!f.userId || cells(f).some((x) => x.campaignId === c.campaignId)));
  const closed: CampaignStats[] = CLOSED.map((c) => ({
    campaignId: c.campaignId, name: c.name, status: "closed" as const, clientId: CLIENT_ID(c.client), client: c.client, ownerId: c.owner,
    ownerName: PEOPLE.find((p) => p.userId === c.owner)?.name ?? null, target: c.target, openedAt: `${back(c.opened)}T09:00:00Z`,
    closedAt: `${back(c.closed)}T09:00:00Z`, firstHireAt: `${back(c.closed + 2)}T09:00:00Z`, lastActivityAt: `${back(c.closed)}T09:00:00Z`,
    found: 0, shortlisted: 0, contacted: 0, replied: 0, interviewed: 0, hired: c.hired,
    progress: { hired: c.hired, target: c.target, share: 1 }, daysOpen: c.opened - c.closed, daysToFirstHire: 73, daysToFill: 75,
    quiet: false, quietDays: null, activeInPeriod: false,
  })).filter((c) => !f.campaignId || c.campaignId === f.campaignId);
  const all = [...open, ...closed];
  const byClient = new Map<string, CampaignStats[]>();
  for (const c of all) byClient.set(c.clientId!, [...(byClient.get(c.clientId!) ?? []), c]);
  return {
    ...env,
    quietAfterDays: 7,
    campaigns: all,
    clients: [...byClient.entries()].map(([clientId, cs]) => ({
      clientId, name: cs[0]!.client!, campaigns: cs.length, active: cs.filter((c) => c.status === "active").length,
      hired: cs.reduce((t, c) => t + c.hired, 0), planned: cs.reduce((t, c) => t + c.target, 0),
      medianDaysToFirstHire: { days: null, n: 1 }, replied: r(cs.reduce((t, c) => t + c.replied, 0), cs.reduce((t, c) => t + c.contacted, 0)),
    })),
  };
}

/* ── one campaign ── */

export function reportFixture(id: string, f: Filters, role: Role = "admin"): CampaignReport {
  const c = campaignOf(id) ?? CAMPAIGNS[0];
  const scoped = { ...f, campaignId: c.campaignId };
  const cs = cells(scoped);
  const before = cells(scoped, true);
  const st = statsOf(f, c.campaignId);
  const { grain, starts } = slots(f);
  const ints = spread(total(cs, "interviews"), starts.length, 2);
  const hires = spread(total(cs, "hires"), starts.length, 5);
  const shortlisted = total(cs, "shortlisted");
  const contacted = Math.round(shortlisted * 0.75);
  const replied = Math.min(contacted, Math.max(total(cs, "interviews"), Math.round((total(cs, "replied") + total(cs, "waReplied")) * 0.45)));
  const found = total(cs, "sourced");
  const emails = total(cs, "emails"), calls = total(cs, "calls"), wa = total(cs, "wa");
  const answered = total(cs, "replied") + total(cs, "connected") + total(cs, "waReplied");
  const step = (sid: string, label: string, n: number) => ({ id: sid, label, n });
  const steps = [
    step("found", "Found", found), step("shortlisted", "On shortlist", shortlisted), step("contacted", "Contacted", contacted),
    step("replied", "Replied", replied), step("interviewing", "Interviewing", total(cs, "interviews")), step("hired", "Hired", total(cs, "hires")),
  ];
  const owner = PEOPLE.find((p) => p.userId === c.owner);
  const people = PEOPLE.filter((p) => cs.some((x) => x.userId === p.userId)).map((p) => {
    const mine = cs.filter((x) => x.userId === p.userId);
    return {
      userId: p.userId, name: p.name, shortlisted: total(mine, "shortlisted"), emails: total(mine, "emails"), calls: total(mine, "calls"),
      whatsapp: total(mine, "wa"), interviews: total(mine, "interviews"), hires: total(mine, "hires"),
    };
  });
  return {
    ...fxEnvelope(f, role, noCampaigns()),
    campaign: {
      campaignId: c.campaignId, name: c.name, client: c.client, status: "active", ownerId: c.owner, ownerName: owner?.name ?? null,
      members: people.map((p) => ({ userId: p.userId, name: p.name })), openedAt: st.openedAt, daysOpen: st.daysOpen,
      progress: { hired: c.hired, target: c.target },
      health: st.quiet ? { word: "quiet", days: st.quietDays } : c.hired >= c.target ? { word: "filled" } : { word: "moving" },
      inProgress: Math.round(shortlisted * 1.4) + 3,
    },
    milestones: [
      { id: "opened", at: back(st.daysOpen), daysFromOpening: 0 },
      { id: "firstShortlist", at: back(st.daysOpen - 2), daysFromOpening: 2 },
      { id: "firstContact", at: back(st.daysOpen - 4), daysFromOpening: 4 },
      { id: "firstHire", at: c.hired > 0 ? back(st.daysOpen - 18) : null, daysFromOpening: c.hired > 0 ? 18 : null },
      { id: "filled", at: null, daysFromOpening: null },
    ],
    figures: {
      hires: { n: total(cs, "hires"), prev: total(before, "hires") },
      interviews: { n: total(cs, "interviews"), prev: total(before, "interviews") },
      replies: { n: replied, prev: total(before, "replied"), contacted },
      found: { n: found, prev: total(before, "sourced") },
    },
    funnel: {
      cohort: { from: back(periodDays(f.period) - 1), to: back(0) },
      steps,
      rates: steps.slice(1).map((s, i) => ({ id: s.id, label: s.label, ...r(s.n, steps[i]!.n) })),
    },
    trend: { grain, points: starts.map((start, i) => ({ start, interviews: ints[i]!, hires: hires[i]! })) },
    stageTime: [
      { stage: "shortlisted", median: { days: 3, n: 12 }, workspace: { days: 4, n: 60 } },
      { stage: "outreach", median: { days: 6, n: 9 }, workspace: { days: 5, n: 48 } },
      { stage: "interviewing", median: { days: 9, n: 5 }, workspace: { days: 11, n: 21 } },
    ],
    people,
    sourcing: {
      bySource: split(found, [9, 6, 3, 2]).map((n, i) => ({ source: ["ours", "db1", "db2", "other"][i]!, label: ["our DB", "DB-1", "DB-2", "Other"][i]!, found: n })),
      bought: role === "recruiter" ? null : Math.round(found * 0.45),
    },
    outreach: {
      channels: {
        email: { sent: emails, replied: total(cs, "replied"), bounced: Math.round(emails * 0.03), scheduled: 2, awaiting: Math.max(0, emails - total(cs, "replied") - 4), reply: r(total(cs, "replied"), emails), bounce: r(Math.round(emails * 0.03), emails), previous: { sent: total(before, "emails"), replied: total(before, "replied") } },
        calls: { placed: calls, connected: total(cs, "connected"), talkSeconds: total(cs, "talk"), avgSeconds: total(cs, "connected") ? Math.round(total(cs, "talk") / total(cs, "connected")) : null, connect: r(total(cs, "connected"), calls), previous: { placed: total(before, "calls"), connected: total(before, "connected") }, outcomes: [], withRecording: 0, withSummary: 0, bestHour: null },
        whatsapp: { connected: true, sent: wa, replied: total(cs, "waReplied"), reply: r(total(cs, "waReplied"), wa), previous: { sent: total(before, "wa"), replied: total(before, "waReplied") } },
      },
      all: { sent: emails + calls + wa, answered, answer: r(answered, emails + calls + wa), previous: { sent: total(before, "emails") + total(before, "calls") + total(before, "wa"), answered: total(before, "replied") + total(before, "connected") + total(before, "waReplied") } },
      gaps: { noFollowUp: 3, unanswered: 2, notContacted: Math.max(0, shortlisted - contacted) },
    },
    waitingLongest: [
      { campaignCandidateId: "cc-1", candidateId: "p-asha", campaignId: c.campaignId, name: "Asha Verma", campaign: c.name, stage: "outreach", step: "waiting for a reply", days: 19, pastThreshold: true, ownerName: owner?.name ?? null },
      { campaignCandidateId: "cc-3", candidateId: "p-neha", campaignId: c.campaignId, name: "Neha Kulkarni", campaign: c.name, stage: "interviewing", step: null, days: 9, pastThreshold: false, ownerName: owner?.name ?? null },
    ],
  };
}

/* ── Outreach ── */

export function outreachPageFixture(f: Filters, role: Role = "admin"): OutreachAnalytics & OutreachExtras {
  const cs = cells(f);
  const before = cells(f, true);
  const env = fxEnvelope(f, role, noCampaigns());
  const sum = (k: Parameters<typeof total>[1], from = cs) => total(from, k);
  const { grain, starts } = slots(f);
  const n = starts.length;
  const e = spread(sum("emails"), n, 0), er = spread(sum("replied"), n, 3);
  const k = spread(sum("calls"), n, 4), kr = spread(sum("connected"), n, 6);
  const w = spread(sum("wa"), n, 8), wr = spread(sum("waReplied"), n, 1);
  const team = role === "owner" || role === "admin";
  const campaignRows = CAMPAIGNS.filter((c) => cs.some((x) => x.campaignId === c.campaignId)).map((c) => {
    const m = cs.filter((x) => x.campaignId === c.campaignId);
    const sent = total(m, "emails") + total(m, "calls") + total(m, "wa");
    const answered = total(m, "replied") + total(m, "connected") + total(m, "waReplied");
    return {
      campaignId: c.campaignId, name: c.name,
      email: { sent: total(m, "emails"), replied: total(m, "replied"), bounced: 0, scheduled: 0, awaiting: 0, reply: r(total(m, "replied"), total(m, "emails")) },
      calls: { placed: total(m, "calls"), connected: total(m, "connected"), talkSeconds: total(m, "talk"), avgSeconds: null, connect: r(total(m, "connected"), total(m, "calls")) },
      whatsapp: { connected: true, sent: total(m, "wa"), replied: total(m, "waReplied") },
      sent, answered, answer: r(answered, sent),
    };
  }).sort((a, b) => b.sent - a.sent);
  const byPerson = PEOPLE.filter((p) => cs.some((x) => x.userId === p.userId)).map((p) => {
    const m = cs.filter((x) => x.userId === p.userId);
    return {
      userId: p.userId, name: p.name,
      email: { sent: total(m, "emails"), replied: total(m, "replied"), reply: r(total(m, "replied"), total(m, "emails")) },
      calls: { placed: total(m, "calls"), connected: total(m, "connected"), avgSeconds: total(m, "connected") ? Math.round(total(m, "talk") / total(m, "connected")) : null, connect: r(total(m, "connected"), total(m, "calls")) },
      whatsapp: { sent: total(m, "wa"), replied: total(m, "waReplied") },
    };
  }).sort((a, b) => b.email.sent + b.calls.placed + (b.whatsapp.sent) - (a.email.sent + a.calls.placed + a.whatsapp.sent));
  const sent = sum("emails"), replied = sum("replied");
  const hub: OutreachHub = {
    fromServer: true,
    channels: {
      email: { sent, replied, bounced: Math.round(sent * 0.03), scheduled: 4, awaiting: Math.max(0, sent - replied - 9), reply: r(replied, sent), bounce: r(Math.round(sent * 0.03), sent), previous: { sent: sum("emails", before), replied: sum("replied", before) } },
      calls: {
        placed: sum("calls"), connected: sum("connected"), talkSeconds: sum("talk"), avgSeconds: sum("connected") ? Math.round(sum("talk") / sum("connected")) : null,
        connect: r(sum("connected"), sum("calls")), previous: { placed: sum("calls", before), connected: sum("connected", before) },
        outcomes: sum("calls") ? [
          { outcome: "connected", n: sum("connected") },
          { outcome: "no_answer", n: Math.ceil((sum("calls") - sum("connected")) * 0.6) },
          { outcome: "voicemail", n: Math.floor((sum("calls") - sum("connected")) * 0.4) },
        ] : [],
        withRecording: Math.round(sum("connected") * 0.6), withSummary: sum("connected"), bestHour: sum("calls") >= 20 ? { hour: 16, n: 14, answered: 10, answer: r(10, 14) } : null,
      },
      whatsapp: { connected: true, sent: sum("wa"), replied: sum("waReplied"), reply: r(sum("waReplied"), sum("wa")), previous: { sent: sum("wa", before), replied: sum("waReplied", before) } },
    },
    all: {
      sent: sent + sum("calls") + sum("wa"), answered: replied + sum("connected") + sum("waReplied"),
      answer: r(replied + sum("connected") + sum("waReplied"), sent + sum("calls") + sum("wa")),
      previous: { sent: sum("emails", before) + sum("calls", before) + sum("wa", before), answered: sum("replied", before) + sum("connected", before) + sum("waReplied", before) },
    },
    campaigns: campaignRows,
    byPerson: team ? byPerson : null,
    weekly: starts.map((start, i) => ({
      start, email: { sent: e[i]!, answered: er[i]! }, calls: { sent: k[i]!, answered: kr[i]! }, whatsapp: { sent: w[i]!, answered: wr[i]! },
    })),
    grain,
    email: { timeToFirstReply: replied >= 3 ? { hours: 6, n: replied } : { hours: null, n: replied }, bounce: r(Math.round(sent * 0.03), sent), bestHour: sent >= 30 ? { hour: 10, n: 22, answered: 7, answer: r(7, 22) } : null },
  };
  return {
    days: periodDays(f.period),
    totals: { drafted: 0, sent, replied, noReply: 0, bounced: 0, awaiting: 0, failedToSend: 0, medianHoursToReply: 6, replyRate: sent ? replied / sent : null },
    byCampaign: [], byTouch: [], byHour: [], stalls: { draftsWaiting: 0, unlogged: 0 },
    ...env,
    reply: r(replied, sent), timeToReply: { hours: replied >= 3 ? 6 : null, n: replied }, waiting: Math.max(0, sent - replied - 9), showByHour: false,
    hub,
  };
}

/* ── Sourcing ── */

export function sourcingFixture(f: Filters, role: Role = "admin"): SourcingPage {
  const cs = cells(f);
  const before = cells(f, true);
  const found = total(cs, "sourced");
  const shortlisted = total(cs, "shortlisted");
  const { grain, starts } = slots(f);
  const daily = spread(found, starts.length, 1);
  const dailyS = spread(shortlisted, starts.length, 4);
  const parts = split(found, [9, 6, 3, 2]);
  const sl = split(shortlisted, [10, 5, 2, 1]);
  const ids = ["ours", "db1", "db2", "other"];
  const labels = ["our DB", "DB-1", "DB-2", "Other"];
  return {
    ...fxEnvelope(f, role, noCampaigns()),
    totals: {
      found: { n: found, prev: total(before, "sourced") },
      decided: Math.round(found * 0.72),
      shortlisted: { n: shortlisted, prev: total(before, "shortlisted") },
      bought: role === "recruiter" ? null : { n: parts[1]! + parts[2]!, prev: Math.round((parts[1]! + parts[2]!) * 0.8) },
      added: { n: Math.round(found * 0.08), prev: 3 },
    },
    bySource: ids.map((id, i) => ({ source: id, label: labels[i]!, found: parts[i]!, shortlisted: sl[i]!, contacted: Math.round(sl[i]! * 0.7), interviewed: Math.round(sl[i]! * 0.2), hired: i === 0 && sl[i]! > 5 ? 1 : 0 })),
    daily: starts.map((day, i) => ({ day, found: daily[i]!, shortlisted: dailyS[i]!, automated: Math.round(daily[i]! * 0.4) })),
    grain,
    byCampaign: CAMPAIGNS.filter((c) => cs.some((x) => x.campaignId === c.campaignId)).map((c, i) => {
      const m = cs.filter((x) => x.campaignId === c.campaignId);
      const fnd = total(m, "sourced");
      return {
        campaignId: c.campaignId, name: c.name, found: fnd, unseen: Math.round(fnd * 0.18), shortlisted: total(m, "shortlisted"),
        rejected: Math.round(fnd * 0.3), lastSearchAt: `${back(QUIET[c.campaignId] ?? (i % 3))}T10:00:00Z`,
        lastSearchBy: PEOPLE.find((p) => p.userId === c.owner)?.name ?? null,
      };
    }).sort((a, b) => b.found - a.found),
    companies: found ? [
      ["Razorpay", 14, 4], ["Freshworks", 11, 3], ["Zoho", 9, 2], ["Swiggy", 8, 3], ["Postman", 6, 2], ["Chargebee", 5, 1],
    ].map(([name, n, s]) => ({ companyId: `co-${String(name).toLowerCase()}`, name: String(name), found: Math.round(Number(n) * scaleOf(f)), shortlisted: Math.round(Number(s) * scaleOf(f)) })) : [],
    unseen: Math.round(found * 0.18),
    timeToDecision: { days: 1.5, n: 40 },
    reasons: found ? [
      { label: "Too senior", n: Math.round(found * 0.09) }, { label: "Wrong city", n: Math.round(found * 0.07) },
      { label: "Missing a must-have skill", n: Math.round(found * 0.06) }, { label: "Larger company than the client", n: Math.round(found * 0.04) },
    ] : [],
    automated: { on: 3, companies: 24 },
  };
}

/* ── the hub, from the same world ── */

export function hubFixture(f: Filters, role: Role = "admin"): SummaryAnalytics {
  const base = summaryFixture(f, role);
  if (noCampaigns()) return base;
  const cs = cells(f);
  const before = cells(f, true);
  const out = outreachPageFixture(f, role).hub!;
  const src = sourcingFixture(f, role);
  const camps = campaignsPageFixture(f, role).campaigns.filter((c) => c.status === "active");
  const hires = total(cs, "hires");
  const steps = [
    { id: "found", label: "Found", n: total(cs, "sourced") },
    { id: "shortlisted", label: "On shortlist", n: total(cs, "shortlisted") },
    { id: "contacted", label: "Contacted", n: Math.round(total(cs, "shortlisted") * 0.75) },
    { id: "replied", label: "Replied", n: Math.min(Math.round(total(cs, "shortlisted") * 0.75), Math.max(total(cs, "interviews"), Math.round((total(cs, "replied") + total(cs, "waReplied")) * 0.45))) },
    { id: "interviewing", label: "Interviewing", n: total(cs, "interviews") },
    { id: "hired", label: "Hired", n: hires },
  ];
  const daily14 = slots({ ...f, period: { kind: "days", days: 14 } }).starts;
  const d14 = spread(Math.round(total(cells({ ...f, period: { kind: "days", days: 14 } }), "sourced")), 14, 1);
  return {
    ...base,
    outcomes: {
      hires: { n: hires, prev: total(before, "hires"), planned: camps.reduce((t, c) => t + c.target, 0) },
      interviews: { n: total(cs, "interviews"), prev: total(before, "interviews") },
      replies: { n: out.all.answered, prev: out.all.previous.answered, contacted: steps[2]!.n },
    },
    lookAt: [],
    campaigns: {
      active: camps.length,
      opened: 1,
      quiet: camps.filter((c) => c.quiet).length,
      waiting: 12,
      daysToFirstHire: { days: 18, n: 4 },
      funnel: { cohort: { from: back(periodDays(f.period) - 1), to: back(0) }, steps, rates: steps.slice(1).map((s, i) => ({ id: s.id, label: s.label, ...r(s.n, steps[i]!.n) })) },
      list: camps.map((c) => ({
        campaignId: c.campaignId, name: c.name, client: c.client, found: c.found, inProgress: c.shortlisted + c.interviewed, hired: c.hired, target: c.target,
        health: c.quiet ? { word: "quiet" as const, days: c.quietDays } : c.hired >= c.target ? { word: "filled" as const } : { word: "moving" as const },
      })),
    },
    sourcing: {
      found: src.totals.found,
      bySource: src.bySource.map((s) => ({ source: s.source, label: s.label, found: s.found })),
      shortlisted: r(src.totals.shortlisted.n, src.totals.decided),
      automated: { found: Math.round(src.totals.found.n * 0.4), kept: true },
      bought: src.totals.bought?.n ?? null,
      daily: daily14.map((day, i) => ({ day, found: d14[i]! })),
    },
    outreach: {
      all: out.all,
      channels: {
        email: { sent: out.channels.email.sent, answered: out.channels.email.replied, answer: out.channels.email.reply },
        calls: { sent: out.channels.calls.placed, answered: out.channels.calls.connected, answer: out.channels.calls.connect },
        whatsapp: { connected: true, sent: out.channels.whatsapp.sent, answered: out.channels.whatsapp.replied, answer: out.channels.whatsapp.reply },
      },
      weekly: out.weekly ?? [],
      timeToFirstReply: out.email.timeToFirstReply,
      waiting: out.channels.email.awaiting,
    },
  };
}

/* ── a person's page: their own work per campaign comes from the same world ── */
export function personWorldFixture(userId: string, f: Filters, role: Role, mine: boolean): PersonAnalytics {
  const base = personFixture(userId, f, role, mine);
  const zero = noCampaigns();
  if (zero) return base;
  const cs = cells({ ...f, userId });
  const ids = (ON[userId] ?? []).map(([id]) => id).filter((id) => !f.campaignId || id === f.campaignId);
  return {
    ...base,
    campaigns: ids.flatMap((id) => {
      const c = campaignOf(id);
      if (!c) return [];
      const st = statsOf(f, id);
      const m = cs.filter((x) => x.campaignId === id);
      const prior = base.campaigns.find((x) => x.campaignId === id);
      return [{
        campaignId: id, name: c.name, client: c.client,
        role: c.owner === userId ? "owner" as const : "member" as const,
        progress: { hired: st.progress.hired, target: st.progress.target },
        inProgress: prior?.inProgress ?? st.shortlisted,
        health: st.quiet ? { word: "quiet" as const, days: st.quietDays ?? 9 } : st.progress.hired >= st.progress.target ? { word: "filled" as const } : { word: "moving" as const },
        mine: { shortlisted: total(m, "shortlisted"), emails: total(m, "emails"), calls: total(m, "calls"), interviews: total(m, "interviews"), hires: total(m, "hires") },
      }];
    }),
  };
}
