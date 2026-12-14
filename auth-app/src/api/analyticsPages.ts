/* eslint-disable @typescript-eslint/no-explicit-any */
import type { AnalyticsQuery, Envelope, Health, Median, OutreachHub, OverviewAnalytics, Pair, WaitingPerson } from "./analytics";
import { analyticsQs } from "./analytics";
import { adaptHub, envelope, funnelOf, healthOf, sourceLabel, waiting } from "./analyticsWire";
import { api } from "./client";

/**
 * The reads behind the Campaigns, one campaign's and the Sourcing analytics pages (docs/analytics-api.md):
 *   GET /v1/analytics/campaigns/:id/report   one campaign, every figure read by the same functions as the lists
 *   GET /v1/analytics/sourcing               where people came from, day by day, by source, by campaign
 * Read defensively at the edge, like analyticsWire.ts: what an older server does not send is absent, never a zero.
 */

type W = any;
const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const list = (v: unknown): W[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const pair = (v: W): Pair => ({ n: num(v?.n), prev: num(v?.prev) });
const days = (v: W): Median => ({ days: num(v?.n) >= 3 ? numOrNull(v?.days ?? v?.medianDays) : null, n: num(v?.n) });

/* ── one campaign ── */

export type CampaignPerson = {
  userId: string | null;
  name: string;
  shortlisted: number;
  emails: number;
  calls: number;
  whatsapp: number | null;
  interviews: number;
  hires: number;
};

export type CampaignReport = Envelope & {
  campaign: {
    campaignId: string;
    name: string;
    client: string | null;
    status: "active" | "closed";
    ownerId: string | null;
    ownerName: string | null;
    members: Array<{ userId: string; name: string }>;
    openedAt: string;
    daysOpen: number;
    progress: { hired: number; target: number };
    health: Health | null;
    inProgress: number;
  } | null;
  milestones: Array<{ id: string; at: string | null; daysFromOpening: number | null }>;
  figures: { hires: Pair; interviews: Pair; replies: Pair & { contacted: number }; found: Pair } | null;
  funnel: OverviewAnalytics["funnel"] | null;
  trend: { grain: "day" | "week"; points: Array<{ start: string; interviews: number; hires: number }> } | null;
  stageTime: Array<{ stage: string; median: Median; workspace: Median }>;
  people: CampaignPerson[];
  sourcing: { bySource: Array<{ source: string; label: string; found: number }>; bought: number | null } | null;
  outreach: (Pick<OutreachHub, "channels" | "all"> & { gaps: { noFollowUp: number; unanswered: number; notContacted: number } }) | null;
  waitingLongest: WaitingPerson[];
};

export function adaptReport(w: W): CampaignReport {
  const c = w?.campaign;
  const hub = w?.outreach ? adaptHub(w.outreach) : null;
  return {
    ...envelope(w),
    campaign: c ? {
      campaignId: str(c.campaignId),
      name: str(c.name, "A campaign"),
      client: strOrNull(c.client),
      status: c.status === "closed" ? "closed" : "active",
      ownerId: strOrNull(c.ownerId),
      ownerName: strOrNull(c.ownerName),
      members: list(c.members).map((m) => ({ userId: str(m.userId), name: str(m.name, "A teammate") })),
      openedAt: str(c.openedAt),
      daysOpen: num(c.daysOpen),
      progress: { hired: num(c.progress?.hired), target: num(c.progress?.target) },
      health: healthOf(c.health),
      inProgress: num(c.inProgress),
    } : null,
    milestones: list(w?.milestones).map((m) => ({ id: str(m.id), at: strOrNull(m.at), daysFromOpening: numOrNull(m.daysFromOpening) })),
    figures: w?.figures ? {
      hires: pair(w.figures.hires),
      interviews: pair(w.figures.interviews),
      replies: { ...pair(w.figures.replies), contacted: num(w.figures.replies?.contacted) },
      found: pair(w.figures.found),
    } : null,
    funnel: w?.funnel ? funnelOf(w.funnel) : null,
    trend: w?.trend ? {
      grain: w.trend.grain === "day" ? "day" : "week",
      points: list(w.trend.points).map((p) => ({ start: str(p.weekStart ?? p.start), interviews: num(p.interviews), hires: num(p.hires) })),
    } : null,
    stageTime: list(w?.stageTime).map((s) => ({ stage: str(s.stage), median: days(s.median), workspace: days(s.workspace) })),
    people: list(w?.people).map((p) => ({
      userId: strOrNull(p.userId),
      name: str(p.name, "A teammate"),
      shortlisted: num(p.shortlisted),
      emails: num(p.emails),
      calls: num(p.calls),
      whatsapp: numOrNull(p.whatsapp),
      interviews: num(p.interviews),
      hires: num(p.hires),
    })),
    sourcing: w?.sourcing ? {
      bySource: list(w.sourcing.bySource).map((s) => ({ source: str(s.source), label: sourceLabel(str(s.source)), found: num(s.found) })),
      bought: numOrNull(w.sourcing.bought),
    } : null,
    outreach: hub ? {
      channels: hub.channels,
      all: hub.all,
      gaps: { noFollowUp: num(w.outreach.gaps?.noFollowUp), unanswered: num(w.outreach.gaps?.unanswered), notContacted: num(w.outreach.gaps?.notContacted) },
    } : null,
    waitingLongest: list(w?.waitingLongest).map(waiting),
  };
}

export const getCampaignReport = (campaignId: string, q: AnalyticsQuery, init: { signal?: AbortSignal } = {}) =>
  api<unknown>("GET", `/v1/analytics/campaigns/${encodeURIComponent(campaignId)}/report${analyticsQs(q)}`, undefined, init).then(adaptReport);

/* ── sourcing ── */

export type SourcingPage = Envelope & {
  totals: { found: Pair; decided: number; shortlisted: Pair; bought: Pair | null; added: Pair };
  bySource: Array<{ source: string; label: string; found: number; shortlisted: number; contacted: number; interviewed: number; hired: number }>;
  daily: Array<{ day: string; found: number; shortlisted: number; automated: number | null }>;
  grain: "day" | "week";
  byCampaign: Array<{ campaignId: string; name: string; found: number; unseen: number; shortlisted: number; rejected: number; lastSearchAt: string | null; lastSearchBy: string | null }>;
  companies: Array<{ companyId: string; name: string; found: number; shortlisted: number }>;
  unseen: number;
  timeToDecision: Median;
  reasons: Array<{ label: string; n: number }>;
  automated: { on: number; companies: number };
};

export function adaptSourcing(w: W): SourcingPage {
  const t = w?.totals ?? {};
  const sl = t.shortlisted ?? {};
  return {
    ...envelope(w),
    totals: {
      found: pair(t.found),
      decided: num(t.decided),
      shortlisted: { n: num(sl.n ?? sl), prev: num(t.prevShortlisted?.n ?? t.prevShortlisted) },
      bought: t.bought ? pair(t.bought) : null,
      added: pair(t.added),
    },
    bySource: list(w?.bySource).map((s) => ({
      source: str(s.source),
      label: sourceLabel(str(s.source)),
      found: num(s.found ?? s.added),
      shortlisted: num(s.shortlisted),
      contacted: num(s.contacted),
      interviewed: num(s.interviewed),
      hired: num(s.hired),
    })),
    daily: list(w?.daily).map((d) => ({ day: str(d.day), found: num(d.found), shortlisted: num(d.shortlisted), automated: numOrNull(d.automatedFound) })),
    grain: w?.dailyGrain === "week" ? "week" : "day",
    byCampaign: list(w?.byCampaign).map((c) => ({
      campaignId: str(c.campaignId),
      name: str(c.name, "A campaign"),
      found: num(c.found),
      unseen: num(c.unseen),
      shortlisted: num(c.shortlisted?.n ?? c.shortlisted),
      rejected: num(c.rejected),
      lastSearchAt: strOrNull(c.lastSearchAt),
      lastSearchBy: strOrNull(c.lastSearchBy),
    })),
    companies: list(w?.companies).map((c) => ({ companyId: str(c.companyId), name: str(c.name), found: num(c.found), shortlisted: num(c.shortlisted) })),
    unseen: num(w?.unseen?.total ?? w?.unseen),
    timeToDecision: days(w?.timeToDecision),
    reasons: list(w?.reasons).map((r) => ({ label: str(r.label, "No reason given"), n: num(r.n) })),
    automated: { on: num(w?.automatedState?.on), companies: num(w?.walk?.companies) },
  };
}

export const getSourcingPage = (q: AnalyticsQuery, init: { signal?: AbortSignal } = {}) =>
  api<unknown>("GET", `/v1/analytics/sourcing${analyticsQs(q)}`, undefined, init).then(adaptSourcing);
