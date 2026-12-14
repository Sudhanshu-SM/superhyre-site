import { filtersKey } from "../analyticsFilters";
import { FilterBar } from "./FilterBar";
import { PageFrame } from "./PageFrame";
import { ANALYTICS_TITLE, type AnalyticsRoute } from "./routes";
import { againstWords } from "./scope";
import { useAnalyticsUrl } from "./useAnalyticsUrl";
import type { TermId } from "./terms";

/**
 * Campaigns, Sourcing and Outreach analytics, before their phase is built (plan 19.3 to 19.5): the page's frame (back
 * to Analytics, its title, the filter bar, so the filters travel), and one plain line on what will be here. No figures
 * are drawn, real or made up.
 */

const COMING: Readonly<Record<"analytics-campaigns" | "analytics-sourcing" | "analytics-outreach", { line: string; terms: readonly TermId[] }>> = {
  "analytics-campaigns": {
    line: "Every campaign as a set: which are moving, where people drop, hires against target and how long each step takes. This page is being built.",
    terms: ["activeCampaigns", "health", "funnel", "daysToFirstHire", "timeToHire"],
  },
  "analytics-sourcing": {
    line: "Who was found, from where (our DB, DB-1, DB-2 and the rest), and how many were worth shortlisting. This page is being built.",
    terms: ["found", "source", "decided", "shortlistRate"],
  },
  "analytics-outreach": {
    line: "Whether emails and calls get answered, which follow-up earns the answers, and when people pick up. This page is being built.",
    terms: ["touches", "answered", "replyRate", "connectRate", "timeToFirstReply"],
  },
};

export function PlaceholderPage({ route }: { route: "analytics-campaigns" | "analytics-sourcing" | "analytics-outreach" }): JSX.Element {
  const url = useAnalyticsUrl(route as AnalyticsRoute);
  const c = COMING[route];
  return (
    <PageFrame
      title={ANALYTICS_TITLE[route]}
      back={{ href: url.href("analytics-overview"), label: "Analytics" }}
      summary={c.line}
      bar={<FilterBar filters={url.filters} onChange={url.setFilters} canPickPerson={url.canPickPerson} withView={url.standing === "recruiter"} against={againstWords(null, url.filters)} />}
      terms={c.terms}
      scrollKey={`${route}?${filtersKey(url.filters)}`}
      ready
    >
      {null}
    </PageFrame>
  );
}

export const CampaignsAnalyticsPage = () => <PlaceholderPage route="analytics-campaigns" />;
export const SourcingAnalyticsPage = () => <PlaceholderPage route="analytics-sourcing" />;
export const OutreachAnalyticsPage = () => <PlaceholderPage route="analytics-outreach" />;
