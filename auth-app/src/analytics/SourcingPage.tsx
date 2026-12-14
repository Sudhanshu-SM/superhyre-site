import { useCallback } from "react";
import { filtersKey, filtersToParams } from "../analyticsFilters";
import { getSourcingPage, type SourcingPage } from "../api/analyticsPages";
import { Block } from "./charts";
import { sourcingFixture } from "./fixtures/world";
import { fmt } from "./format";
import { FilterBar } from "./FilterBar";
import { Big, Card, Columns, Ghost, HBars, Kpis, Legend, Named, pctOf, slotLabel, Strip, Table, Two, type Column } from "./kit";
import { PageFrame } from "./PageFrame";
import { againstWords, periodWords } from "./scope";
import type { TermId } from "./terms";
import { useAnalyticsRead } from "./useAnalyticsRead";
import { useAnalyticsUrl } from "./useAnalyticsUrl";

/**
 * Sourcing analytics: who was found, from where, and how many were worth shortlisting. Four big numbers, people found
 * over the period with the shortlisted part, each source and what came of its people, then the campaigns (a row opens
 * the campaign's page), the companies people work at now, and why people were passed over.
 */

const TERMS: readonly TermId[] = ["shortlisted"];
type CampaignRow = SourcingPage["byCampaign"][number];
type SourceRow = SourcingPage["bySource"][number];
const ago = (iso: string | null): string => {
  if (!iso) return "never searched";
  const d = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86_400_000));
  return d === 0 ? "searched today" : d === 1 ? "searched yesterday" : `searched ${d} days ago`;
};

export function SourcingAnalyticsPage(): JSX.Element {
  const url = useAnalyticsUrl("analytics-sourcing");
  const { filters, standing } = url;
  const key = `sourcing-page?${filtersKey(filters)}`;
  const read = useAnalyticsRead<SourcingPage>(
    key,
    useCallback((signal: AbortSignal) => getSourcingPage(filtersToParams(filters), { signal }), [filters]),
    () => sourcingFixture(filters, standing),
  );
  const d = read.data;
  const bar = <FilterBar filters={filters} onChange={url.setFilters} canPickPerson={url.canPickPerson} withView={standing === "recruiter"} against={againstWords(d?.period, filters)} />;

  return (
    <PageFrame
      title="Sourcing"
      back={{ href: url.href("analytics-overview"), label: "Analytics" }}
      summary={d ? `${periodWords(filters)}: ${fmt(d.totals.found.n)} people found, ${fmt(d.totals.shortlisted.n)} shortlisted.` : "Who was found, from where, and how many were worth shortlisting."}
      bar={bar}
      terms={TERMS}
      readAt={read.at}
      onRefresh={read.retry}
      busy={read.dim}
      scrollKey={key}
      ready={!!d}
    >
      {read.failed ? (
        <Block what="sourcing" title="Sourcing" state={{ failed: true }} onRetry={read.retry} skeleton={null} height={240} />
      ) : !d ? (
        <div className="ak"><div className="ak-kpis">{[0, 1, 2, 3].map((i) => <Ghost key={i} h={112} />)}</div><Ghost h={320} /></div>
      ) : (
        <SourcingBody d={d} href={(id) => url.href("analytics-campaign", { extra: { id } })} />
      )}
    </PageFrame>
  );
}

function SourcingBody({ d, href }: { d: SourcingPage; href: (campaignId: string) => string }): JSX.Element {
  const t = d.totals;
  const grain = d.grain;
  /* Day by day reads as noise past six weeks: fold into weeks. */
  const days = d.daily;
  const points = grain === "day" && days.length > 45
    ? Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => {
      const chunk = days.slice(i * 7, i * 7 + 7);
      return { day: chunk[0]!.day, found: chunk.reduce((n, x) => n + x.found, 0), shortlisted: chunk.reduce((n, x) => n + x.shortlisted, 0), week: true };
    })
    : days.map((x) => ({ ...x, week: grain === "week" }));

  const srcCols: Array<Column<SourceRow>> = [
    { id: "name", label: "Source", sort: (s) => s.label, cell: (s) => <Named name={s.label} /> },
    { id: "found", label: "Found", num: true, sort: (s) => s.found, cell: (s) => fmt(s.found) },
    { id: "short", label: "Shortlisted", num: true, sort: (s) => s.shortlisted, cell: (s) => <Two n={s.shortlisted} sub={pctOf(s.shortlisted, s.found, 5)} /> },
    { id: "cont", label: "Contacted", num: true, sort: (s) => s.contacted, cell: (s) => fmt(s.contacted) },
    { id: "int", label: "Interviewed", num: true, sort: (s) => s.interviewed, cell: (s) => fmt(s.interviewed) },
    { id: "hired", label: "Hired", num: true, sort: (s) => s.hired, cell: (s) => <span className={s.hired ? undefined : "is-muted"}>{fmt(s.hired)}</span> },
  ];
  const campCols: Array<Column<CampaignRow>> = [
    { id: "name", label: "Campaign", sort: (c) => c.name, cell: (c) => <Named name={c.name} href={href(c.campaignId)} sub={`${ago(c.lastSearchAt)}${c.lastSearchBy ? ` by ${c.lastSearchBy}` : ""}`} /> },
    { id: "found", label: "Found", num: true, sort: (c) => c.found, cell: (c) => fmt(c.found) },
    { id: "short", label: "Shortlisted", num: true, sort: (c) => c.shortlisted, cell: (c) => <Two n={c.shortlisted} sub={pctOf(c.shortlisted, c.found, 5)} /> },
    { id: "rej", label: "Rejected", num: true, sort: (c) => c.rejected, cell: (c) => fmt(c.rejected) },
    { id: "unseen", label: "Not looked at", num: true, sort: (c) => c.unseen, cell: (c) => <span className={c.unseen ? "axs-warn" : "is-muted"}>{fmt(c.unseen)}</span> },
  ];

  return (
    <div className="ak">
      <Kpis items={[
        { label: "People found", value: t.found.n, prev: t.found.prev, pct: true, note: `${fmt(t.decided)} looked at` },
        { label: "Shortlisted", value: t.shortlisted.n, prev: t.shortlisted.prev, note: `${pctOf(t.shortlisted.n, t.decided, 5)} of those looked at` },
        { label: "Not looked at yet", value: d.unseen, note: "found, waiting for a decision", warn: d.unseen > 0 },
        t.bought
          ? { label: "Profiles bought", value: t.bought.n, prev: t.bought.prev, invert: true, note: t.shortlisted.n ? `${(t.bought.n / Math.max(1, t.shortlisted.n)).toFixed(1)} for each shortlisted` : undefined }
          : { label: "Added by hand", value: t.added.n, prev: t.added.prev, note: "forms, extension, imports" },
      ]} />

      <Card title="Found and shortlisted" flush>
        <div className="axs-chart">
          <div className="axs-chart-h">
            <Big value={t.found.n} prev={t.found.prev} pct unit="found" />
            <Legend items={[{ label: "Found", tone: "ak-c-slate", value: fmt(t.found.n) }, { label: "Shortlisted", tone: "ak-c-accent", value: fmt(t.shortlisted.n) }]} />
          </div>
          {points.length ? (
            <Columns
              height={180}
              showTop="none"
              every={points.length > 20 ? 5 : points.length > 10 ? 2 : 1}
              label="People found and shortlisted over the period"
              series={[{ id: "f", label: "Found", tone: "ak-c-slate" }, { id: "s", label: "Shortlisted", tone: "ak-c-accent" }]}
              points={points.map((p) => ({ key: p.day, label: slotLabel(p.day, p.week ? "week" : "day"), tip: p.week ? `Week of ${slotLabel(p.day, "week")}` : slotLabel(p.day, "day"), values: [p.found, p.shortlisted] }))}
            />
          ) : <p className="ak-empty">Nobody found in this period.</p>}
        </div>
        <Strip items={[
          { label: "Looked at", value: fmt(t.decided), sub: pctOf(t.decided, t.found.n, 5) + " of found" },
          { label: "Decided in", value: d.timeToDecision.days != null ? `${fmt(d.timeToDecision.days)} days` : "–", sub: "typical, from found to a decision" },
          { label: "Automated search", value: fmt(d.automated.on), sub: `${d.automated.on === 1 ? "campaign" : "campaigns"} searching on their own` },
          { label: "Companies searched", value: fmt(d.automated.companies), sub: "by the company walk" },
        ]} />
      </Card>

      <Card title="By source" flush bare>
        <Table label="People by source" rows={d.bySource.filter((s) => s.found > 0)} columns={srcCols} rowKey={(s) => s.source} initialSort={{ id: "found", dir: "desc" }} empty="Nobody found in this period." />
      </Card>

      <Card title="By campaign" flush bare>
        <Table label="People found by campaign" rows={d.byCampaign} columns={campCols} rowKey={(c) => c.campaignId} hrefOf={(c) => href(c.campaignId)} initialSort={{ id: "found", dir: "desc" }} empty="No campaign searched in this period." />
      </Card>

      <div className="ak-row is-1-1">
        <Card title="Where they work now">
          {d.companies.length
            ? <HBars items={d.companies.slice(0, 8).map((c) => ({ id: c.companyId, label: c.name, value: c.found, sub: `${fmt(c.shortlisted)} shortlisted` }))} />
            : <p className="ak-empty">No company on record yet.</p>}
        </Card>
        <Card title="Why people were passed over">
          {d.reasons.length
            ? <HBars items={d.reasons.slice(0, 6).map((r, i) => ({ id: `${i}`, label: r.label, value: r.n }))} />
            : <p className="ak-empty">Nobody rejected in this period.</p>}
        </Card>
      </div>
    </div>
  );
}
