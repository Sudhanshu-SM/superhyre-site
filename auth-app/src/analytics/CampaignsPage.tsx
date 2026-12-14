import { useCallback } from "react";
import { filtersKey, filtersToParams } from "../analyticsFilters";
import { getCampaignsAnalytics, type CampaignStats, type CampaignsAnalytics } from "../api/analytics";
import { Block } from "./charts";
import { campaignsPageFixture } from "./fixtures/world";
import { fmt } from "./format";
import { FilterBar } from "./FilterBar";
import { campaignColumns } from "./campaigns/columns";
import { Card, Ghost, Kpis, Meter, Named, Seg, Table } from "./kit";
import { PageFrame } from "./PageFrame";
import { analyticsHref } from "./routes";
import { againstWords, periodWords } from "./scope";
import type { TermId } from "./terms";
import { useAnalyticsRead } from "./useAnalyticsRead";
import { useAnalyticsUrl } from "./useAnalyticsUrl";

/**
 * Campaigns analytics: every campaign side by side, in one table (owner, 14 Dec 2026). Four big numbers, then a row a
 * campaign with where its people are and how far it is from its plan; a row opens that campaign's own page. Under it
 * the clients, a row narrowing the page to that client.
 */

const TERMS: readonly TermId[] = ["hires", "planned", "interviews", "contacted", "health"];
type State = "active" | "closed" | "all";
const median = (xs: number[]): number | null => {
  if (xs.length < 3) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2);
};

export function CampaignsPage(): JSX.Element {
  const url = useAnalyticsUrl("analytics-campaigns");
  const { filters, standing } = url;
  const state = (url.param("state") || "active") as State;
  const key = `campaigns?${filtersKey(filters)}&state=${state}`;
  const read = useAnalyticsRead<CampaignsAnalytics>(
    key,
    useCallback((signal: AbortSignal) => { void signal; return getCampaignsAnalytics({ ...filtersToParams(filters), state }); }, [filters, state]),
    () => {
      const all = campaignsPageFixture(filters, standing);
      return { ...all, campaigns: all.campaigns.filter((c) => state === "all" || c.status === state) };
    },
  );
  const d = read.data;
  const rows = d?.campaigns ?? [];
  const open = rows.filter((c) => c.status === "active");
  const hired = rows.reduce((t, c) => t + c.progress.hired, 0);
  const target = rows.reduce((t, c) => t + c.progress.target, 0);
  const quiet = open.filter((c) => c.quiet).length;
  const firstHire = median(rows.flatMap((c) => (c.daysToFirstHire !== null ? [c.daysToFirstHire] : [])));
  const hrefOf = (c: CampaignStats) => url.href("analytics-campaign", { extra: { id: c.campaignId } });

  const columns = campaignColumns(rows, hrefOf, "full");

  const clients = d?.clients ?? [];
  const bar = (
    <FilterBar
      filters={filters}
      onChange={url.setFilters}
      canPickPerson={url.canPickPerson}
      withView={standing === "recruiter"}
      against={againstWords(d?.period, filters)}
      extra={<Seg label="Which campaigns" value={state} onChange={(v) => url.setParam("state", v === "active" ? null : v)} options={[{ id: "active", label: "Open" }, { id: "closed", label: "Closed" }, { id: "all", label: "All" }]} />}
      extraSet={state !== "active"}
      onClearExtra={() => url.setParam("state", null)}
    />
  );

  return (
    <PageFrame
      title="Campaigns"
      back={{ href: url.href("analytics-overview"), label: "Analytics" }}
      summary={d ? `${periodWords(filters)}: ${fmt(hired)} of ${fmt(target)} planned hires made across ${rows.length} ${rows.length === 1 ? "campaign" : "campaigns"}${quiet ? `; ${quiet} gone quiet` : ""}.` : "Every campaign, side by side."}
      bar={bar}
      terms={TERMS}
      readAt={read.at}
      onRefresh={read.retry}
      busy={read.dim}
      scrollKey={key}
      ready={!!d}
    >
      {read.failed ? (
        <Block what="the campaigns" title="Campaigns" state={{ failed: true }} onRetry={read.retry} skeleton={null} height={240} />
      ) : !d ? (
        <div className="ak"><div className="ak-kpis">{[0, 1, 2, 3].map((i) => <Ghost key={i} h={112} />)}</div><Ghost h={420} /></div>
      ) : (
        <div className="ak">
          <Kpis items={[
            { label: "Open campaigns", value: open.length, note: quiet ? `${quiet} quiet for over a week` : "all of them moving", warn: quiet > 0 },
            { label: "Hired so far", value: hired, of: target || null, note: "since each campaign opened" },
            { label: "Moved to interview", value: rows.reduce((t, c) => t + c.interviewed, 0), note: "in the period" },
            { label: "Days to a first hire", value: firstHire ?? "–", note: firstHire === null ? "shows after 3 campaigns have a hire" : "typical, from opening" },
          ]} />
          <Card title="Every campaign" flush bare>
            <Table label="Every campaign in the period" rows={rows} columns={columns} rowKey={(c) => c.campaignId} hrefOf={hrefOf} initialSort={{ id: "found", dir: "desc" }} foot={rows.length > 1} empty={state === "closed" ? "No closed campaigns." : "No campaigns in this period."} />
          </Card>
          {clients.length > 1 && (
            <Card title="By client" flush bare>
              <Table
                label="Campaigns by client"
                rows={clients}
                rowKey={(c) => c.clientId}
                hrefOf={(c) => analyticsHref("analytics-campaigns", { ...filters, clientId: c.clientId, campaignId: null }, { extra: { state: state === "active" ? null : state } })}
                initialSort={{ id: "planned", dir: "desc" }}
                columns={[
                  { id: "name", label: "Client", sort: (c) => c.name, cell: (c) => <Named name={c.name} sub={`${c.campaigns} ${c.campaigns === 1 ? "campaign" : "campaigns"}, ${c.active} open`} /> },
                  { id: "planned", label: "Hired", num: true, width: 140, sort: (c) => c.planned, cell: (c) => <Meter n={c.hired} of={c.planned} /> },
                  { id: "replied", label: "Replied", num: true, sort: (c) => c.replied.rate ?? -1, cell: (c) => (c.replied.rate === null ? <span className="is-muted">–</span> : `${Math.round(c.replied.rate)}%`) },
                ]}
              />
            </Card>
          )}
        </div>
      )}
    </PageFrame>
  );
}
