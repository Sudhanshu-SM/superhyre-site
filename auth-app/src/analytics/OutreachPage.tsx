import { useCallback, useState } from "react";
import { filtersKey, filtersToParams } from "../analyticsFilters";
import { getOutreachFor, type OutreachAnalytics, type OutreachExtras, type OutreachHub } from "../api/analytics";
import { OUTCOME_LABEL } from "../callsView";
import { Block } from "./charts";
import { outreachPageFixture } from "./fixtures/world";
import { duration, fmt } from "./format";
import { FilterBar } from "./FilterBar";
import {
  Big, Card, CHANNELS, Columns, Facts, Ghost, HBars, Kpis, Legend, Named, pctOf, Seg, slotLabel, Strip, Table, Two, Who,
  type Column, type Series,
} from "./kit";
import { PageFrame } from "./PageFrame";
import { againstWords, periodWords } from "./scope";
import type { TermId } from "./terms";
import { useAnalyticsRead } from "./useAnalyticsRead";
import { useAnalyticsUrl } from "./useAnalyticsUrl";

/**
 * Outreach analytics (owner, 14 Dec 2026: "a graph of emails, WhatsApp messages and calls; then how many were made for
 * each campaign and which recruiter made how many; a recruiter opens their page"). Four big numbers, one chart of every
 * channel over the period (sent, or answered), then the same counts by campaign and by recruiter, each row a door.
 */

const TERMS: readonly TermId[] = ["touches", "answered", "replyRate", "connectRate", "timeToFirstReply", "awaitingReply"];
type CampaignRow = OutreachHub["campaigns"][number];
type PersonRow = NonNullable<OutreachHub["byPerson"]>[number];
const HOUR = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

export function OutreachPage(): JSX.Element {
  const url = useAnalyticsUrl("analytics-outreach");
  const { filters, standing, seesTeam } = url;
  const key = `outreach-page?${filtersKey(filters)}`;
  const read = useAnalyticsRead<OutreachAnalytics & OutreachExtras>(
    key,
    useCallback((signal: AbortSignal) => getOutreachFor(filtersToParams(filters), { signal }), [filters]),
    () => outreachPageFixture(filters, standing),
  );
  const d = read.data;
  const h = d?.hub ?? null;

  const bar = (
    <FilterBar filters={filters} onChange={url.setFilters} canPickPerson={url.canPickPerson} withView={standing === "recruiter"} against={againstWords(d?.period, filters)} />
  );

  return (
    <PageFrame
      title="Outreach"
      back={{ href: url.href("analytics-overview"), label: "Analytics" }}
      summary={h ? `${periodWords(filters)}: ${fmt(h.all.sent)} emails, calls and messages; ${fmt(h.all.answered)} answered (${pctOf(h.all.answered, h.all.sent, 5)}).` : "Emails, calls and WhatsApp, and what came back."}
      bar={bar}
      terms={TERMS}
      readAt={read.at}
      onRefresh={read.retry}
      busy={read.dim}
      scrollKey={key}
      ready={!!d}
    >
      {read.failed ? (
        <Block what="outreach" title="Outreach" state={{ failed: true }} onRetry={read.retry} skeleton={null} height={240} />
      ) : !d ? (
        <div className="ak"><div className="ak-kpis">{[0, 1, 2, 3].map((i) => <Ghost key={i} h={112} />)}</div><Ghost h={340} /><Ghost h={300} /></div>
      ) : !h ? (
        <p className="ak-empty">This server does not count outreach by channel yet.</p>
      ) : (
        <OutreachBody h={h} days={d.period.days} url={url} seesTeam={seesTeam} />
      )}
    </PageFrame>
  );
}

function OutreachBody({ h, days, url, seesTeam }: { h: OutreachHub; days: number; url: ReturnType<typeof useAnalyticsUrl>; seesTeam: boolean }): JSX.Element {
  const [measure, setMeasure] = useState<"sent" | "answered">("sent");
  const e = h.channels.email, c = h.channels.calls, w = h.channels.whatsapp;
  const wa = w.connected;
  const series: Series[] = wa ? [...CHANNELS] : CHANNELS.slice(0, 2);
  const grain = h.grain ?? (days <= 14 ? "day" : "week");
  const weekly = h.weekly ?? [];
  const pick = (x: { sent: number; answered: number } | null) => (x ? (measure === "sent" ? x.sent : x.answered) : 0);

  const campaignHref = (r: CampaignRow) => (r.campaignId ? url.href("analytics-campaign", { extra: { id: r.campaignId } }) : null);
  const personHref = (p: PersonRow) => (p.userId && seesTeam ? url.href("analytics-person", { userId: p.userId }) : null);
  const total = <T,>(rows: readonly T[], f: (r: T) => number) => rows.reduce((t, r) => t + f(r), 0);
  const camp = h.campaigns;
  const people = h.byPerson ?? [];
  const pSent = (p: PersonRow) => p.email.sent + p.calls.placed + (p.whatsapp?.sent ?? 0);
  const pAns = (p: PersonRow) => p.email.replied + p.calls.connected + (p.whatsapp?.replied ?? 0);

  const campCols: Array<Column<CampaignRow>> = [
    { id: "name", label: "Campaign", sort: (r) => r.name, cell: (r) => <Named name={r.name} href={campaignHref(r)} />, foot: "All campaigns" },
    { id: "email", label: "Emails", num: true, sort: (r) => r.email.sent, cell: (r) => <Two n={r.email.sent} sub={`${fmt(r.email.replied)} replied`} />, foot: fmt(total(camp, (r) => r.email.sent)) },
    { id: "calls", label: "Calls", num: true, sort: (r) => r.calls.placed, cell: (r) => <Two n={r.calls.placed} sub={`${fmt(r.calls.connected)} picked up`} />, foot: fmt(total(camp, (r) => r.calls.placed)) },
    ...(wa ? [{ id: "wa", label: "WhatsApp", num: true, sort: (r: CampaignRow) => r.whatsapp.sent, cell: (r: CampaignRow) => <Two n={r.whatsapp.sent} sub={`${fmt(r.whatsapp.replied)} replied`} />, foot: fmt(total(camp, (r) => r.whatsapp.sent)) }] : []),
    { id: "all", label: "Total", num: true, sort: (r) => r.sent, cell: (r) => fmt(r.sent), foot: fmt(total(camp, (r) => r.sent)) },
    { id: "ans", label: "Answered", num: true, sort: (r) => (r.sent ? r.answered / r.sent : -1), cell: (r) => <Two n={pctOf(r.answered, r.sent, 5)} sub={`${fmt(r.answered)} of ${fmt(r.sent)}`} />, foot: pctOf(total(camp, (r) => r.answered), total(camp, (r) => r.sent), 5) },
  ];
  const personCols: Array<Column<PersonRow>> = [
    { id: "name", label: "Recruiter", sort: (p) => p.name, cell: (p) => <Who name={p.name} href={personHref(p)} />, foot: "Team" },
    { id: "email", label: "Emails", num: true, sort: (p) => p.email.sent, cell: (p) => <Two n={p.email.sent} sub={`${fmt(p.email.replied)} replied`} />, foot: fmt(total(people, (p) => p.email.sent)) },
    { id: "calls", label: "Calls", num: true, sort: (p) => p.calls.placed, cell: (p) => <Two n={p.calls.placed} sub={`${fmt(p.calls.connected)} picked up`} />, foot: fmt(total(people, (p) => p.calls.placed)) },
    ...(wa ? [{ id: "wa", label: "WhatsApp", num: true, sort: (p: PersonRow) => p.whatsapp?.sent ?? 0, cell: (p: PersonRow) => <Two n={p.whatsapp?.sent ?? 0} sub={`${fmt(p.whatsapp?.replied ?? 0)} replied`} />, foot: fmt(total(people, (p) => p.whatsapp?.sent ?? 0)) }] : []),
    { id: "all", label: "Total", num: true, sort: pSent, cell: (p) => fmt(pSent(p)), foot: fmt(total(people, pSent)) },
    { id: "ans", label: "Answered", num: true, sort: (p) => (pSent(p) ? pAns(p) / pSent(p) : -1), cell: (p) => <Two n={pctOf(pAns(p), pSent(p), 5)} sub={`${fmt(pAns(p))} of ${fmt(pSent(p))}`} />, foot: pctOf(total(people, pAns), total(people, pSent), 5) },
  ];

  return (
    <div className="ak">
      <Kpis items={[
        { label: "Reached out", value: h.all.sent, prev: h.all.previous.sent, pct: true, note: `${fmt(h.all.answered)} answered · ${pctOf(h.all.answered, h.all.sent, 5)}` },
        { label: "Emails sent", value: e.sent, prev: e.previous.sent, pct: true, note: `${fmt(e.replied)} replied · ${pctOf(e.replied, e.sent, 5)}` },
        { label: "Calls placed", value: c.placed, prev: c.previous.placed, pct: true, note: `${fmt(c.connected)} picked up · ${pctOf(c.connected, c.placed, 5)}` },
        wa
          ? { label: "WhatsApp messages", value: w.sent, prev: w.previous.sent, pct: true, note: `${fmt(w.replied)} replied · ${pctOf(w.replied, w.sent, 5)}` }
          : { label: "WhatsApp messages", value: "–", note: "Not connected yet" },
      ]} />

      <Card
        title="Every channel"
        action={<Seg label="Show" value={measure} onChange={setMeasure} options={[{ id: "sent", label: "Sent" }, { id: "answered", label: "Answered" }]} />}
        flush
      >
        <div className="axo-chart">
          <div className="axo-chart-h">
            <Big value={measure === "sent" ? h.all.sent : h.all.answered} prev={measure === "sent" ? h.all.previous.sent : h.all.previous.answered} pct unit={measure} />
            <Legend items={[
              { label: "Emails", tone: "ak-c-email", value: fmt(measure === "sent" ? e.sent : e.replied) },
              { label: "Calls", tone: "ak-c-calls", value: fmt(measure === "sent" ? c.placed : c.connected) },
              wa ? { label: "WhatsApp", tone: "ak-c-whatsapp", value: fmt(measure === "sent" ? w.sent : w.replied) } : { label: "WhatsApp not connected yet", tone: "ak-c-quiet", off: true },
            ]} />
          </div>
          {weekly.length ? (
            <Columns
              height={200}
              showTop="none"
              every={weekly.length > 14 ? 3 : weekly.length > 8 ? 2 : 1}
              label={`Outreach ${measure} on each channel over the period`}
              series={series}
              points={weekly.map((x) => ({
                key: x.start,
                label: slotLabel(x.start, grain),
                tip: grain === "week" ? `Week of ${slotLabel(x.start, "week")}` : slotLabel(x.start, "day"),
                values: [pick(x.email), pick(x.calls), ...(wa ? [pick(x.whatsapp)] : [])],
              }))}
            />
          ) : <p className="ak-empty">Nothing sent in this period.</p>}
        </div>
        <Strip items={[
          { label: "Email replies", value: pctOf(e.replied, e.sent, 5), sub: `${fmt(e.replied)} of ${fmt(e.sent)}`, tone: "ak-c-email" },
          { label: "Calls picked up", value: pctOf(c.connected, c.placed, 5), sub: `${fmt(c.connected)} of ${fmt(c.placed)}`, tone: "ak-c-calls" },
          wa ? { label: "WhatsApp replies", value: pctOf(w.replied, w.sent, 5), sub: `${fmt(w.replied)} of ${fmt(w.sent)}`, tone: "ak-c-whatsapp" } : { label: "WhatsApp", value: "–", sub: "not connected yet" },
          { label: "First email reply", value: h.email.timeToFirstReply.hours != null ? `${fmt(h.email.timeToFirstReply.hours)} h` : "–", sub: "typical wait" },
        ]} />
      </Card>

      <Card title="By campaign" flush bare>
        <Table label="Outreach by campaign" rows={camp} columns={campCols} rowKey={(r) => r.campaignId ?? r.name} hrefOf={campaignHref} initialSort={{ id: "all", dir: "desc" }} foot={camp.length > 1} empty="No outreach in this period." />
      </Card>

      {h.byPerson && (
        <Card title="By recruiter" flush bare>
          <Table label="Outreach by recruiter" rows={people} columns={personCols} rowKey={(p) => p.userId || p.name} hrefOf={personHref} initialSort={{ id: "all", dir: "desc" }} foot={people.length > 1} empty="Nobody reached out in this period." />
        </Card>
      )}

      <div className="ak-row is-1-1">
        <Card title="How calls went">
          {c.outcomes.length ? (
            <HBars items={c.outcomes.map((x) => ({ id: x.outcome, label: OUTCOME_LABEL[x.outcome as keyof typeof OUTCOME_LABEL] ?? x.outcome, value: x.n, tone: x.outcome === "connected" ? "ak-c-calls" : "ak-c-slate" }))} />
          ) : <p className="ak-empty">No calls in this period.</p>}
          <Facts items={[
            { label: "Talk time", value: duration(c.talkSeconds) },
            { label: "A connected call lasts", value: c.avgSeconds ? `about ${duration(c.avgSeconds)}` : "–" },
            { label: "Best hour to call", value: c.bestHour ? `${HOUR(c.bestHour.hour)} · ${pctOf(c.bestHour.answered, c.bestHour.n, 5)} pick up` : "shows after more calls" },
          ]} />
        </Card>
        <Card title="Emails">
          <Facts items={[
            { label: "Replied", value: `${fmt(e.replied)} · ${pctOf(e.replied, e.sent, 5)}` },
            { label: "Waiting on a reply", value: fmt(e.awaiting) },
            { label: "Bounced", value: `${fmt(e.bounced)} · ${pctOf(e.bounced, e.sent, 5)}` },
            { label: "Scheduled to send", value: fmt(e.scheduled) },
            { label: "Best hour to send", value: h.email.bestHour ? `${HOUR(h.email.bestHour.hour)} · ${pctOf(h.email.bestHour.answered, h.email.bestHour.n, 5)} reply` : "shows after more emails" },
          ]} />
        </Card>
      </div>
    </div>
  );
}
