import { DEFAULT_DAYS, type Filters } from "../analyticsFilters";

/**
 * The Analytics section's pages (docs/plans/analytics-section.md, 4.1 and 4.3): their route ids, their addresses,
 * which of the shared filters each one has, which in-page choices belong to it, and the page its back button goes to.
 *
 *   Analytics (the hub)        #/analytics
 *   ├─ Campaigns analytics     #/analytics/campaigns
 *   ├─ Sourcing analytics      #/analytics/sourcing
 *   ├─ Outreach analytics      #/analytics/outreach
 *   ├─ Recruiters              #/analytics/recruiters               (owner, admin)
 *   │   └─ a recruiter's page  #/analytics/recruiters/person?userId=
 *   └─ My work                 #/analytics/me                        (the same page, about oneself)
 *
 * Pure, so the address rules are tested: filters travel down and up, a filter the page arrived at does not have is
 * dropped quietly, and a page's own choices (the table's view, the channel) stay on that page.
 */

export const ANALYTICS_ROUTES = [
  "analytics-overview",
  "analytics-campaigns",
  "analytics-sourcing",
  "analytics-outreach",
  "analytics-recruiters",
  "analytics-person",
  "analytics-campaign",
] as const;
export type AnalyticsRoute = (typeof ANALYTICS_ROUTES)[number];

export const isAnalyticsRoute = (id: string): id is AnalyticsRoute => (ANALYTICS_ROUTES as readonly string[]).includes(id);

export const ANALYTICS_PATH: Readonly<Record<AnalyticsRoute, string>> = {
  "analytics-overview": "/analytics",
  "analytics-campaigns": "/analytics/campaigns",
  "analytics-sourcing": "/analytics/sourcing",
  "analytics-outreach": "/analytics/outreach",
  "analytics-recruiters": "/analytics/recruiters",
  "analytics-person": "/analytics/recruiters/person",
  "analytics-campaign": "/analytics/campaigns/view",
};

/** A person's own page: the same page as a recruiter's, at an address of its own. */
export const MY_WORK_PATH = "/analytics/me";

/** The title each page shows (a person's page shows the person's name, or "My work"). */
export const ANALYTICS_TITLE: Readonly<Record<AnalyticsRoute, string>> = {
  "analytics-overview": "Analytics",
  "analytics-campaigns": "Campaigns analytics",
  "analytics-sourcing": "Sourcing analytics",
  "analytics-outreach": "Outreach analytics",
  "analytics-recruiters": "Recruiters",
  "analytics-person": "A recruiter",
  "analytics-campaign": "A campaign",
};
export const MY_WORK = "My work";

/** Where each page's back button goes: one level up, never "browser back", so a link opened cold still has a way up. */
export function backOf(route: AnalyticsRoute, mine = false): { route: AnalyticsRoute; label: string } | null {
  if (route === "analytics-overview") return null;
  if (route === "analytics-person" && !mine) return { route: "analytics-recruiters", label: "Recruiters" };
  if (route === "analytics-campaign") return { route: "analytics-campaigns", label: "Campaigns" };
  return { route: "analytics-overview", label: "Analytics" };
}

/** The shared filters each page has. Recruiters has no member filter (it is about every member); a person's page is fixed to its person. */
const HAS_MEMBER: Readonly<Record<AnalyticsRoute, boolean>> = {
  "analytics-overview": true,
  "analytics-campaigns": true,
  "analytics-sourcing": true,
  "analytics-outreach": true,
  "analytics-recruiters": false,
  "analytics-person": false,
  "analytics-campaign": true,
};
/** Where a recruiter's "My work / My campaigns" switch is (5.2). */
const HAS_VIEW: Readonly<Record<AnalyticsRoute, boolean>> = {
  "analytics-overview": true,
  "analytics-campaigns": true,
  "analytics-sourcing": true,
  "analytics-outreach": true,
  "analytics-recruiters": false,
  "analytics-person": false,
  "analytics-campaign": true,
};

export const hasMemberFilter = (route: AnalyticsRoute): boolean => HAS_MEMBER[route];
export const hasViewSwitch = (route: AnalyticsRoute): boolean => HAS_VIEW[route];

/** The choices that belong to one page and are dropped when leaving it (17.3). `at` and `call` are on every page. */
export const PAGE_PARAMS: Readonly<Record<AnalyticsRoute, readonly string[]>> = {
  "analytics-overview": [],
  "analytics-campaigns": ["state", "by"],
  "analytics-sourcing": ["source"],
  "analytics-outreach": ["channel"],
  "analytics-recruiters": ["show", "team"],
  "analytics-person": ["kind"],
  "analytics-campaign": ["id"],
  // (the campaign a campaign's page is about rides in `id`, never in the campaign filter)
};
export const TRANSIENT_PARAMS = ["at", "call", "all"] as const;

/** The shared filters as the address writes them, for one page: what it does not have is left out. */
export function sharedQuery(route: AnalyticsRoute, f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.period.kind === "custom") {
    p.set("from", f.period.from);
    p.set("to", f.period.to);
  } else if (f.period.days !== DEFAULT_DAYS) {
    p.set("days", String(f.period.days));
  }
  if (f.campaignId) p.set("campaignId", f.campaignId);
  if (f.clientId) p.set("clientId", f.clientId);
  if (f.userId && HAS_MEMBER[route]) p.set("userId", f.userId);
  if (f.view === "campaigns" && HAS_VIEW[route]) p.set("view", "campaigns");
  return p;
}

export type HrefOpts = {
  /** The person a recruiter's page is about (an owner or admin only); left out for My work. */
  userId?: string | null;
  /** My work rather than someone's page. */
  mine?: boolean;
  /** Page choices and a jump target, written after the filters. Null or "" leaves one out. */
  extra?: Readonly<Record<string, string | null | undefined>>;
};

/** The address of an Analytics page, carrying the filters it has. */
export function analyticsHref(route: AnalyticsRoute, f: Filters, opts: HrefOpts = {}): string {
  const path = route === "analytics-person" && (opts.mine || !opts.userId) ? MY_WORK_PATH : ANALYTICS_PATH[route];
  const p = sharedQuery(route, f);
  if (route === "analytics-person" && opts.userId && !opts.mine) p.set("userId", opts.userId);
  for (const [k, v] of Object.entries(opts.extra ?? {})) if (v) p.set(k, v);
  const q = p.toString();
  return `#${path}${q ? `?${q}` : ""}`;
}

/** The query keys a page keeps when it rewrites its own address: the shared ones, its own choices, and the transient ones. */
export function keptParams(route: AnalyticsRoute): readonly string[] {
  return ["days", "from", "to", "campaignId", "clientId", "userId", "view", ...PAGE_PARAMS[route], ...TRANSIENT_PARAMS];
}
