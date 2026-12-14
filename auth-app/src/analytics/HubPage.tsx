import { useCallback, type ComponentType } from "react";
import { filtersKey, filtersToParams, type Filters } from "../analyticsFilters";
import { emptyCopy, type EmptyCopy } from "../analyticsView";
import { getCampaignsAnalytics, getOverview, getRecruitersFull, getSummary, isFailed, type CampaignStats, type CampaignsAnalytics, type OverviewAnalytics, type PersonRowFull, type RecruitersFull, type SummaryAnalytics } from "../api/analytics";
import { campaignsPageFixture } from "./fixtures/world";
import { ApiError } from "../api/client";
import { Block } from "./charts";
import { recruitersFixture } from "./fixtures";
import { hubFixture } from "./fixtures/world";
import { fmt } from "./format";
import { FilterBar } from "./FilterBar";
import { HubOverview, hubTakeaway, type HubHref } from "./hub/HubOverview";
import { PageFrame } from "./PageFrame";
import { againstWords, periodWords, useScopeWords } from "./scope";
import { useAnalyticsRead } from "./useAnalyticsRead";
import { useAnalyticsUrl } from "./useAnalyticsUrl";

/**
 * Analytics, the hub (plan 6): how hiring is going overall, on one screen, and the way into the four areas. The
 * outcome strip and "Worth a look", then four sections that are the doors to Campaigns, Sourcing, Outreach and
 * Recruiters (My work for a recruiter). One read: GET /v1/analytics/summary; a part that failed on the server says so
 * in its own section only.
 *
 * An older server without the summary read (404) gets the page it had: the overview read drawn by `legacy.Body`.
 */

type HubRead = { kind: "summary"; data: SummaryAnalytics } | { kind: "legacy"; data: OverviewAnalytics };

export type Legacy = {
  Body: ComponentType<{ data: OverviewAnalytics; filters: Filters }>;
  Empty: ComponentType<{ copy: EmptyCopy; art?: boolean }>;
};

const HUB_TERMS = ["hires", "planned", "interviews", "replies", "contacted"] as const;


export function HubPage({ legacy }: { legacy: Legacy }): JSX.Element {
  const url = useAnalyticsUrl("analytics-overview");
  const { filters, standing, seesTeam } = url;
  const load = useCallback(async (signal: AbortSignal): Promise<HubRead> => {
    try {
      return { kind: "summary", data: await getSummary(filtersToParams(filters), { signal }) };
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return { kind: "legacy", data: await getOverview(filtersToParams(filters)) };
      throw e;
    }
  }, [filters]);
  const read = useAnalyticsRead<HubRead>(`summary?${filtersKey(filters)}`, load, () => ({ kind: "summary", data: hubFixture(filters, standing) }));
  const { what, who } = useScopeWords(filters);
  const d = read.data;
  const s = d?.kind === "summary" ? d.data : null;

  const out = s && !isFailed(s.outcomes) ? s.outcomes : null;
  const parts = out
    ? [`${fmt(out.hires.n)} ${out.hires.n === 1 ? "hire" : "hires"}`, `${fmt(out.interviews.n)} moved to interview`, `${fmt(out.replies.n)} ${out.replies.n === 1 ? "reply" : "replies"}`]
    : [];
  const scope = [what || (seesTeam ? "everyone" : standing === "personal" ? "" : filters.view === "campaigns" ? "everyone on your campaigns" : "your work"), who].filter(Boolean).join(", ");
  const summary = s ? hubTakeaway(s, `${periodWords(filters)}${scope ? `, ${scope}` : ""}`) : `${periodWords(filters)}${scope ? `, ${scope}` : ""}${parts.length ? `: ${parts.join(", ")}.` : "."}`;
  /* The open campaigns' rows for the Campaigns table. */
  const camps = useAnalyticsRead<CampaignsAnalytics>(
    `hub-campaigns?${filtersKey(filters)}`,
    useCallback(() => getCampaignsAnalytics({ ...filtersToParams(filters), state: "active" }), [filters]),
    () => {
      const all = campaignsPageFixture(filters, standing);
      return { ...all, campaigns: all.campaigns.filter((c) => c.status === "active") };
    },
  );
  /* The team's rows for the Recruiters card: owners and admins only. */
  const team = useAnalyticsRead<RecruitersFull | null>(
    `hub-team?${filtersKey(filters)}`,
    useCallback((signal: AbortSignal) => (seesTeam ? getRecruitersFull(filtersToParams(filters), { signal }) : Promise.resolve(null)), [filters, seesTeam]),
    () => (seesTeam ? recruitersFixture(filters, standing) : null),
  );
  const href: HubHref = (to, at, extra) => {
    const { userId, ...rest } = extra ?? {};
    return url.href(to, { userId: userId ?? null, extra: { ...rest, ...(at ? { at } : {}) } });
  };

  const bar = (
    <FilterBar
      filters={filters}
      onChange={url.setFilters}
      canPickPerson={url.canPickPerson}
      withView={standing === "recruiter"}
      against={againstWords(d?.data.period, filters)}
    />
  );

  return (
    <PageFrame
      title="Analytics"
      summary={summary}
      bar={bar}
      terms={HUB_TERMS}
      thresholds={s?.thresholds ?? null}
      readAt={read.at}
      onRefresh={read.retry}
      busy={read.dim}
      scrollKey={`hub?${filtersKey(filters)}`}
      ready={!!d}
    >
      {read.failed ? (
        <Block what="Analytics" title="Analytics" state={{ failed: true }} onRetry={read.retry} skeleton={null} height={240} />
      ) : d?.kind === "legacy" ? (
        <legacy.Body data={d.data} filters={filters} />
      ) : (
        <HubBody data={s} loading={!s} retry={read.retry} filters={filters} href={href} seesTeam={seesTeam} people={team.data?.people ?? null} campaigns={camps.data?.campaigns ?? null} Empty={legacy.Empty} />
      )}
    </PageFrame>
  );
}

export function HubBody({ data, loading, filters, href, seesTeam, people, campaigns, Empty }: {
  data: SummaryAnalytics | null;
  loading: boolean;
  retry: () => void;
  filters: Filters;
  href: HubHref;
  seesTeam: boolean;
  people?: readonly PersonRowFull[] | null;
  campaigns?: readonly CampaignStats[] | null;
  Empty?: Legacy["Empty"];
}): JSX.Element {
  const nothing = data?.emptyReason === "no_campaigns";
  if (nothing && Empty) return <Empty copy={emptyCopy("no_campaigns", { days: data?.period.days ?? 30 })} />;
  void filters;
  return <HubOverview data={data} loading={loading} href={href} seesTeam={seesTeam} people={people} campaigns={campaigns} />;
}
