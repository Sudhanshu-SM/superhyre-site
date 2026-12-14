import { useState } from "react";
import "./analytics.css";
import { HBars, type HBar } from "./AnalyticsCharts";
import { filtersToHashQuery, queryOfHash, shortDay, ymd, type Filters } from "./analyticsFilters";
import { DataModal, DataTable, Details, Export, Kpis, Panel, ViewAll, type GhostSpec, type Kpi, type ModalCol } from "./analyticsKit";
import {
  againstBefore,
  csvName,
  dayLabel,
  emptyCopy,
  fmt,
  funnelRows,
  ratioText,
  weeklyTable,
  type EmptyCopy,
} from "./analyticsView";
import type { Envelope, OverviewAnalytics } from "./api/analytics";
import { EmptyArt } from "./EmptyArt";
import { isKnownHash, routeFromHash } from "./nav";
import { HubPage, type Legacy } from "./analytics/HubPage";

export { FilterBar } from "./analytics/FilterBar";
export { RecruitersAnalyticsPage } from "./analytics/RecruitersPage";
export { PersonAnalyticsPage } from "./analytics/PersonPage";
export { CampaignsPage as CampaignsAnalyticsPage } from "./analytics/CampaignsPage";
export { CampaignAnalyticsPage } from "./analytics/CampaignPage";
export { OutreachPage as OutreachAnalyticsPage } from "./analytics/OutreachPage";
export { SourcingAnalyticsPage } from "./analytics/SourcingPage";

/**
 * The entry of the Analytics section's pages (they live in src/analytics/, docs/plans/analytics-section.md), and the
 * page Analytics was before its hub: the overview body below, kept as what the hub draws for an older server. One
 * plain template: three figures in one card, then one chart and one short table. Everything else is behind "Details"
 * or "View all".
 *
 * It reads its own endpoint, keeps the last numbers dimmed while it refetches, says a calm failure with Try again
 * and, where a card has nothing to draw, shows a soft ghost of it with one line on what will appear
 * (GhostChart.tsx). Without an API (fixtures) it draws the same shapes from analyticsFixtures.ts.
 *
 * Orange is used once on the page, for the thing that matters (the hired step). Every other mark is a warm
 * neutral, and a card has two text sizes: its title and everything else.
 */

/** The comparison with the period before, said once, for the Details window. */
const windowLine = (p: Envelope["period"] | undefined): string | null =>
  p && p.from && p.to && p.prevFrom && p.prevTo
    ? `${shortDay(p.from)} to ${shortDay(p.to)}, against ${shortDay(p.prevFrom)} to ${shortDay(p.prevTo)}`
    : null;

const note = (...parts: Array<string | null | undefined | false>): string => parts.filter(Boolean).join(" · ");

/**
 * The page-level empty state: one calm banner above the ghost cards, instead of a strip of zeros. Same words as
 * every other empty state in the app, the picture once.
 */
export function EmptyBlock({ copy, art = true }: { copy: EmptyCopy; art?: boolean }) {
  return (
    <div className="an-banner es is-empty">
      {art && <EmptyArt name="empty-analytics" size={72} />}
      <div className="an-banner-t">
        <h2 className="es-t t-title-sm">{copy.head}</h2>
        <p className="es-p t-body">{copy.text}</p>
      </div>
      {copy.action && <a className="ct-btn es-act" href={copy.action.href}>{copy.action.label}</a>}
    </div>
  );
}

/** A quiet period with data behind it: "Show 90 days" (never a create action) until it is already 90. */
function widen(path: string, f: Filters) {
  if (f.period.kind === "days" && f.period.days >= 90) return null;
  const q = filtersToHashQuery({ ...f, period: { kind: "days", days: 90 } });
  return { label: "Show 90 days", href: `#${path}${q ? `?${q}` : ""}` };
}

const nothingIn = (f: Filters): string => `Nothing in the last ${f.period.kind === "days" ? `${f.period.days} days` : "range you picked"}.`;

/** Whether the last bucket is a week (or day) that is not over yet. */
function lastIsPartial(last: string | undefined, grain: "day" | "week", to: string): boolean {
  if (!last || !to) return false;
  if (grain === "day") return last >= to;
  const d = new Date(`${last.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + 6);
  return ymd(d) > to;
}

/** The rows a card shows before "View all". */
const ROWS = 6;

/* ── Overview ────────────────────────────────────────────────────────────── */

const OVERVIEW_HOW = [
  "A hire is a person at Hired now whose latest move into Hired is in the period; moved back is not a hire. Planned is the number of hires the open campaigns are aiming for.",
  "Moved to interview counts people who entered Interviewing in the period, once each. There is no interview calendar, so we never say interviews held.",
  "Replies are people with a reply noted on a sent email. The numbers are only as complete as the noting.",
  "Under each step of the funnel is the share of the step before: this step's count over that one's.",
];

/**
 * Analytics' hub. An older server without GET /v1/analytics/summary (404) is drawn as this page was: the overview read,
 * with the body below.
 */
export function OverviewAnalyticsPage(): JSX.Element {
  return <HubPage legacy={LEGACY} />;
}

/**
 * Where a "Worth a look" line links. The API still points some at the Recruiters, Outreach and Pipeline pages, which
 * are gone and open this page; a link back to the page already on screen would do nothing, so those are plain text.
 */
function lookLink(href: string): string | null {
  if (!isKnownHash(href)) return "#/";
  return routeFromHash(href) === "analytics-overview" && !queryOfHash(href) ? null : href;
}

type WeekRow = { start: string; label: string; interviews: number; hires: number };

export function OverviewBody({ data, filters }: { data: OverviewAnalytics; filters: Filters }) {
  const [all, setAll] = useState(false);
  const days = data.period.days;
  const page = data.empty;
  const t = data.tiles;
  const rows = funnelRows(data.funnel);
  const trend = data.trend.points;
  const grain = data.trend.grain;
  const funnelEmpty = page || rows.every((r) => r.n === 0);
  const trendEmpty = page || trend.every((p) => p.interviews === 0 && p.hires === 0);
  const partial = lastIsPartial(trend[trend.length - 1]?.start, grain, data.period.to);
  /* The latest first: what a person opens the page for. */
  const weeks: WeekRow[] = [...trend].reverse().map((p, i) => ({
    start: p.start,
    label: `${grain === "week" ? "Week of " : ""}${dayLabel(p.start)}${i === 0 && partial ? " (so far)" : ""}`,
    interviews: p.interviews,
    hires: p.hires,
  }));
  const look = data.lookAt.filter((l) => l.count > 0).slice(0, 3);
  const kpis: Kpi[] = [
    { id: "hires", label: "Hires", value: fmt(t.hires.n), note: note(t.hires.planned > 0 && `of ${fmt(t.hires.planned)} planned`, againstBefore(t.hires.n, t.hires.prev)) },
    { id: "interviews", label: "Moved to interview", value: fmt(t.interviews.n), note: againstBefore(t.interviews.n, t.interviews.prev) },
    { id: "replies", label: "Replies", value: fmt(t.replies.n), note: note(t.replies.contacted > 0 && `of ${fmt(t.replies.contacted)} contacted`, againstBefore(t.replies.n, t.replies.prev)) },
  ];
  const bars: HBar[] = rows.map((r, i) => ({
    id: r.id,
    label: r.label,
    value: r.n,
    count: fmt(r.n),
    share: i === 0 || !r.fromPrev ? null : ratioText(r.fromPrev),
    accent: r.id === "hired",
    title: r.cohort ? r.cohort.text : undefined,
  }));
  const cols: Array<ModalCol<WeekRow>> = [
    { id: "start", label: grain === "week" ? "Week" : "Day", sort: (w) => w.start, cell: (w) => w.label },
    { id: "interviews", label: "Moved to interview", right: true, sort: (w) => w.interviews, cell: (w) => fmt(w.interviews) },
    { id: "hires", label: "Hired", right: true, sort: (w) => w.hires, cell: (w) => fmt(w.hires) },
  ];
  const quietFunnel: GhostSpec = page
    ? { kind: "bars", line: "Shortlist someone and the funnel fills in." }
    : { kind: "bars", line: nothingIn(filters), action: widen("/analytics", filters) };
  const quietWeeks: GhostSpec = page
    ? { kind: "table", line: "Weeks appear as people move to interview." }
    : { kind: "table", line: nothingIn(filters), action: widen("/analytics", filters) };
  return (
    <>
      {page && <EmptyBlock copy={emptyCopy(data.emptyReason, { days })} />}
      {!page && <Kpis
        items={kpis}
        action={
          <Details
            window={windowLine(data.period)}
            how={OVERVIEW_HOW}
            sections={[{
              heading: "Worth a look",
              body: look.length === 0
                ? <p className="an-muted">Nothing needs a look right now.</p>
                : (
                  <ul className="an-look">
                    {look.map((l) => <li key={l.kind}>{lookLink(l.href) ? <a href={lookLink(l.href)!}>{l.text}</a> : l.text}</li>)}
                  </ul>
                ),
            }]}
          />
        }
      />}
      <div className="an-dash is-overview">
        <Panel
          area="fn"
          title="Where people drop"
          sub={`People added ${dayLabel(data.funnel.cohort.from)} to ${dayLabel(data.funnel.cohort.to)}. The percentage is the share of the step before.`}
          ghost={funnelEmpty ? quietFunnel : null}
        >
          <HBars rows={bars} label="People at each step, from found to hired" />
        </Panel>

        <Panel
          area="wk"
          title={grain === "week" ? "By week" : "By day"}
          action={
            <>
              <ViewAll count={weeks.length} shown={ROWS} onOpen={() => setAll(true)} />
              <Export table={trendEmpty ? undefined : weeklyTable(trend)} file={csvName("overview-trend", filters)} />
            </>
          }
          ghost={trendEmpty ? quietWeeks : null}
        >
          <DataTable rows={weeks.slice(0, ROWS)} cols={cols} rowKey={(w) => w.start} sort={null} label="Moved to interview and hired, by week" />
        </Panel>
      </div>

      <DataModal
        open={all}
        onClose={() => setAll(false)}
        title={grain === "week" ? "By week" : "By day"}
        rows={weeks}
        cols={cols}
        rowKey={(w) => w.start}
        searchOf={(w) => w.label}
        tableOf={() => weeklyTable(trend)}
        file={csvName("overview-trend", filters)}
        initialSort={{ col: "start", dir: "desc" }}
        placeholder="Search"
      />
    </>
  );
}

const LEGACY: Legacy = { Body: OverviewBody, Empty: EmptyBlock };
