import type { Envelope, OverviewAnalytics, Ratio } from "./api/analytics";
import type { Filters } from "./analyticsFilters";
import { periodDays, ymd } from "./analyticsFilters";
import { toRatio } from "./analyticsView";

/**
 * What the Analytics page shows when the console runs without an API (design and demo work). Shaped exactly like the
 * API's answer (docs/analytics-api.md). A 7-day period or a custom range answers "nothing in this period", so the
 * quiet state can be seen; everything else is one busy month. "Worth a look" keeps the API's own links (to the
 * old Recruiters, Outreach, Pipeline and Campaigns pages), which now open Analytics itself (nav.ts redirectedHash).
 */

const DAY = 86_400_000;

/** `?empty=1`: a workspace with no campaigns at all, to see the page in its first-day state. */
function noCampaigns(): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("empty") === "1";
}
const back = (n: number) => ymd(new Date(Date.now() - n * DAY));
type Role = Envelope["viewer"]["role"];

function envelope(f: Filters, role: Role, emptyReason: Envelope["emptyReason"] = null): Envelope {
  const empty = noCampaigns() ? "no_campaigns" : emptyReason;
  const days = periodDays(f.period);
  const team = role === "owner" || role === "admin";
  return {
    period: { key: String(days), days, from: back(days - 1), to: back(0), prevFrom: back(days * 2 - 1), prevTo: back(days) },
    timeZone: "Asia/Kolkata",
    viewer: {
      role,
      userId: "me",
      seesTeam: team,
      canPickRecruiter: team,
      view: team ? "team" : f.view === "campaigns" ? "campaigns" : "mine",
      recruiterId: null,
    },
    empty: empty !== null,
    emptyReason: empty,
  };
}

/** Fixtures answer "nothing in this period" for a 7-day period and for any custom range. */
const quiet = (f: Filters): boolean => noCampaigns() || f.period.kind === "custom" || (f.period.kind === "days" && f.period.days === 7);
const r = (n: number, of: number): Ratio => toRatio(n, of);

/* ── Overview ── */

export function overviewFixture(f: Filters, role: Role = "admin"): OverviewAnalytics {
  const base = envelope(f, role, quiet(f) ? "no_activity" : null);
  const zero = quiet(f);
  const days = Math.min(30, periodDays(f.period));
  const weekly = days <= 14;
  const buckets = weekly ? days : 5;
  return {
    ...base,
    tiles: zero
      ? { hires: { n: 0, prev: 0, planned: 6 }, interviews: { n: 0, prev: 0 }, replies: { n: 0, prev: 0, contacted: 0 }, found: { n: 0, prev: 0, series: [] } }
      : {
        hires: { n: 3, prev: 1, planned: 8 },
        interviews: { n: 9, prev: 6 },
        replies: { n: 14, prev: 10, contacted: 52 },
        found: { n: 71, prev: 40, series: Array.from({ length: 30 }, (_, i) => ({ day: back(29 - i), n: (i * 7) % 6 + (i > 20 ? 3 : 0) })) },
      },
    funnel: {
      cohort: { from: base.period.from, to: base.period.to },
      steps: zero
        ? ["found", "shortlisted", "contacted", "replied", "interviewing", "hired"].map((id) => ({ id, label: LABEL[id]!, n: 0 }))
        : [
          { id: "found", label: "Found", n: 80 },
          { id: "shortlisted", label: "Shortlisted (ever)", n: 41 },
          { id: "contacted", label: "Contacted", n: 30 },
          { id: "replied", label: "Replied", n: 12 },
          { id: "interviewing", label: "Interviewing", n: 7 },
          { id: "hired", label: "Hired", n: 3 },
        ],
      rates: zero
        ? []
        : [
          { id: "kept", label: "Kept after search", ...r(41, 80) },
          { id: "reachedOut", label: "Reached out to", ...r(30, 41) },
          { id: "replied", label: "Replied", ...r(12, 30) },
          { id: "interviewing", label: "Moved to interview", ...r(7, 12) },
          { id: "hired", label: "Hired", ...r(3, 7) },
        ],
    },
    trend: {
      grain: weekly ? "day" : "week",
      points: zero
        ? []
        : Array.from({ length: buckets }, (_, i) => ({
          start: back((buckets - 1 - i) * (weekly ? 1 : 7)),
          interviews: [1, 3, 2, 4, 3, 5, 2][i % 7] ?? 1,
          hires: i % 3 === 2 ? 1 : 0,
        })),
    },
    lookAt: zero
      ? []
      : [
        { kind: "quiet_campaign", count: 1, text: "1 campaign has been quiet for 7 days or more", campaignId: null, href: "#/analytics/campaigns" },
        { kind: "waiting", count: 5, text: "5 people have waited longer than usual", campaignId: null, href: "#/analytics/pipeline" },
        { kind: "unlogged_replies", count: 6, text: "6 sent emails have nothing noted after 4 days", campaignId: null, href: "#/analytics/outreach" },
      ],
  };
}

const LABEL: Record<string, string> = {
  found: "Found", shortlisted: "Shortlisted (ever)", contacted: "Contacted", replied: "Replied", interviewing: "Interviewing", hired: "Hired",
};
