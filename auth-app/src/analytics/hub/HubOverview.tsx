import type { CampaignStats, PersonRowFull, SummaryAnalytics } from "../../api/analytics";
import { campaignColumns } from "../campaigns/columns";
import { teamColumns } from "../recruiters/TeamTable";
import { isFailed } from "../../api/analytics";
import { fmt } from "../format";
import {
  Big, Card, CHANNELS, Columns, Door, Facts, Ghost, HBars, Kpis, Legend, pctOf, slotLabel, Split, Strip, Table,
  type ColPoint, type Kpi, type Series,
} from "../kit";
import "./hub.css";

/**
 * Analytics, the hub (owner, 14 Dec 2026: "the main analytics page should be fairly simple and good feeling"; no
 * "Needs a look"). Four big numbers, each one a door; outreach on every channel beside sourcing (its graph and
 * details); then two full tables, the recruiters and the campaigns, each row opening that campaign's or that
 * person's page. The filters travel with every door.
 */

export type HubTo = "analytics-campaigns" | "analytics-sourcing" | "analytics-outreach" | "analytics-recruiters" | "analytics-person" | "analytics-campaign";
export type HubHref = (to: HubTo, at?: string, extra?: Record<string, string>) => string;

export function HubOverview({ data, loading, href, seesTeam, people, campaigns }: {
  data: SummaryAnalytics | null;
  loading: boolean;
  href: HubHref;
  seesTeam: boolean;
  /** The team's rows, for the Recruiters card (owner and admin). */
  people?: readonly PersonRowFull[] | null;
  /** The open campaigns' rows, for the Campaigns table. */
  campaigns?: readonly CampaignStats[] | null;
}): JSX.Element {
  if (loading || !data) return <HubGhost />;
  const o = isFailed(data.outcomes) ? null : data.outcomes;
  const s = isFailed(data.sourcing) ? null : data.sourcing;
  const kpis: Kpi[] = [
    { label: "Hired", value: o?.hires.n ?? "–", prev: o?.hires.prev, note: o ? `in the period, against ${fmt(o.hires.planned)} planned` : undefined, href: href("analytics-campaigns") },
    { label: "Moved to interview", value: o?.interviews.n ?? "–", prev: o?.interviews.prev, note: "against the period before", href: href("analytics-campaigns") },
    { label: "Answered", value: o?.replies.n ?? "–", prev: o?.replies.prev, note: "replies, calls picked up, WhatsApp replies", href: href("analytics-outreach") },
    { label: "People found", value: s?.found.n ?? "–", prev: s?.found.prev, pct: true, note: s ? `${fmt(s.shortlisted.n)} shortlisted` : undefined, href: href("analytics-sourcing") },
  ];
  return (
    <div className="ak axh2">
      <Kpis items={kpis} />
      <div className="ak-row is-2-1">
        <OutreachCard data={data} href={href} />
        <SourcingCard data={data} href={href} />
      </div>
      {seesTeam ? <TeamTable people={people ?? null} href={href} /> : <MyWorkCard data={data} href={href} />}
      <CampaignsTable rows={campaigns ?? null} href={href} />
    </div>
  );
}

/** The page's one line: what came of the period. */
export function hubTakeaway(data: SummaryAnalytics | null, period: string): string {
  if (!data) return period;
  const o = isFailed(data.outcomes) ? null : data.outcomes;
  const s = isFailed(data.sourcing) ? null : data.sourcing;
  if (!o) return period;
  const hires = o.hires.n > 0 ? `${fmt(o.hires.n)} ${o.hires.n === 1 ? "hire" : "hires"}${o.hires.planned ? ` of ${fmt(o.hires.planned)} planned` : ""}` : "no hires yet";
  return `${period}: ${hires}, ${fmt(o.interviews.n)} moved to interview${s ? `, ${fmt(s.found.n)} people found` : ""}.`;
}

/* ── outreach on every channel ── */

function OutreachCard({ data, href }: { data: SummaryAnalytics; href: HubHref }): JSX.Element {
  const out = isFailed(data.outreach) ? null : data.outreach;
  if (!out) return <Card title="Outreach" action={<Door href={href("analytics-outreach")}>Open</Door>}><p className="ak-empty">Outreach could not be read just now.</p></Card>;
  const wa = out.channels.whatsapp;
  const series: Series[] = wa.connected ? [...CHANNELS] : CHANNELS.slice(0, 2);
  const grain = data.period.days <= 14 ? "day" : "week";
  const points: ColPoint[] = out.weekly.map((w) => ({
    key: w.start,
    label: slotLabel(w.start, grain),
    tip: grain === "week" ? `Week of ${slotLabel(w.start, "week")}` : slotLabel(w.start, "day"),
    values: [w.email.sent, w.calls.sent, ...(wa.connected ? [w.whatsapp?.sent ?? 0] : [])],
  }));
  return (
    <Card
      title="Outreach"
      action={<Door href={href("analytics-outreach")}>Open outreach</Door>}
      flush
    >
      <div className="axh2-out">
        <div className="axh2-out-h">
          <Big value={out.all.sent} prev={out.all.previous.sent} pct unit="sent" />
          <Legend items={[
            { label: "Emails", tone: "ak-c-email", value: fmt(out.channels.email.sent) },
            { label: "Calls", tone: "ak-c-calls", value: fmt(out.channels.calls.sent) },
            wa.connected ? { label: "WhatsApp", tone: "ak-c-whatsapp", value: fmt(wa.sent) } : { label: "WhatsApp not connected yet", tone: "ak-c-quiet", off: true },
          ]} />
        </div>
        {points.length ? (
          <Columns points={points} series={series} height={150} label="Outreach sent on each channel, over the period" every={points.length > 10 ? 2 : 1} showTop="none" />
        ) : <p className="ak-empty">Nothing sent in this period.</p>}
      </div>
      <Strip items={[
        { label: "Email replies", value: pctOf(out.channels.email.answered, out.channels.email.sent, 5), sub: `${fmt(out.channels.email.answered)} of ${fmt(out.channels.email.sent)}`, tone: "ak-c-email", href: href("analytics-outreach") },
        { label: "Calls picked up", value: pctOf(out.channels.calls.answered, out.channels.calls.sent, 5), sub: `${fmt(out.channels.calls.answered)} of ${fmt(out.channels.calls.sent)}`, tone: "ak-c-calls", href: href("analytics-outreach") },
        wa.connected
          ? { label: "WhatsApp replies", value: pctOf(wa.answered, wa.sent, 5), sub: `${fmt(wa.answered)} of ${fmt(wa.sent)}`, tone: "ak-c-whatsapp", href: href("analytics-outreach") }
          : { label: "WhatsApp", value: "–", sub: "not connected yet" },
        { label: "First reply", value: out.timeToFirstReply.hours != null ? `${fmt(out.timeToFirstReply.hours)} h` : "–", sub: "typical wait for an email reply" },
      ]} />
    </Card>
  );
}

/* ── sourcing: its graph and details ── */

function SourcingCard({ data, href }: { data: SummaryAnalytics; href: HubHref }): JSX.Element {
  const s = isFailed(data.sourcing) ? null : data.sourcing;
  if (!s) return <Card title="Sourcing" action={<Door href={href("analytics-sourcing")}>Open sourcing</Door>}><p className="ak-empty">Sourcing could not be read just now.</p></Card>;
  const days = s.daily.slice(-14);
  const tones = ["ak-c-accent", "ak-c-slate", "ak-c-line", "ak-c-quiet"];
  return (
    <Card title="Sourcing" action={<Door href={href("analytics-sourcing")}>Open sourcing</Door>}>
      <Big value={s.found.n} prev={s.found.prev} pct unit="found" />
      {days.length > 0 && (
        <Columns
          height={110}
          hi={days.length - 1}
          showTop="none"
          label="People found each day over the last 14 days"
          series={[{ id: "found", label: "Found", tone: "ak-c-quiet" }]}
          every={13}
          points={days.map((d) => ({ key: d.day, label: slotLabel(d.day, "day"), tip: slotLabel(d.day, "day"), values: [d.found] }))}
        />
      )}
      <Split items={s.bySource.map((b, i) => ({ id: b.source, label: b.label, value: b.found, tone: tones[i] ?? "ak-c-quiet" }))} />
      <Facts items={[
        { label: "Shortlisted", value: `${fmt(s.shortlisted.n)}${s.shortlisted.of ? ` · ${pctOf(s.shortlisted.n, s.shortlisted.of, 5)} of those looked at` : ""}` },
        { label: "Found by automated search", value: fmt(s.automated.found) },
        ...(s.bought != null ? [{ label: "Profiles bought", value: fmt(s.bought) }] : []),
      ]} />
    </Card>
  );
}

/* ── the campaigns, a full table ── */

function CampaignsTable({ rows, href }: { rows: readonly CampaignStats[] | null; href: HubHref }): JSX.Element {
  const hrefOf = (c: CampaignStats) => href("analytics-campaign", undefined, { id: c.campaignId });
  return (
    <Card title="Campaigns" flush bare>
      {rows ? (
        <Table label="Open campaigns" rows={rows} columns={campaignColumns(rows, hrefOf, "brief")} rowKey={(c) => c.campaignId} hrefOf={hrefOf} initialSort={{ id: "found", dir: "desc" }} foot={rows.length > 1} empty="No open campaigns." corner={<Door href={href("analytics-campaigns")}>All campaigns</Door>} />
      ) : <Ghost h={280} />}
    </Card>
  );
}

/* ── the team, a full table ── */

function TeamTable({ people, href }: { people: readonly PersonRowFull[] | null; href: HubHref }): JSX.Element {
  const rows = (people ?? []).filter((p) => p.active !== false && (p.sourced ?? 0) + p.emails.sent + p.calls.placed + p.moves.shortlisted > 0);
  const hrefOf = (p: PersonRowFull) => (p.userId ? href("analytics-person", undefined, { userId: p.userId }) : null);
  return (
    <Card title="Recruiters" flush bare>
      {people ? (
        <Table label="Recruiters in the period" rows={rows} columns={teamColumns(rows, hrefOf, "brief")} rowKey={(p) => p.userId ?? p.name} hrefOf={hrefOf} initialSort={{ id: "interviews", dir: "desc" }} foot={rows.length > 1} empty="Nobody was active in this period." corner={<Door href={href("analytics-recruiters")}>All recruiters</Door>} />
      ) : <Ghost h={280} />}
    </Card>
  );
}

function MyWorkCard({ data, href }: { data: SummaryAnalytics; href: HubHref }): JSX.Element {
  const me = data.me && !isFailed(data.me) ? data.me : null;
  return (
    <Card title="My work" action={<Door href={href("analytics-person")}>Open</Door>}>
      {me ? (
        <HBars items={[
          { id: "s", label: "Shortlisted", value: me.shortlisted.n },
          { id: "i", label: "Moved to interview", value: me.interviews.n },
          { id: "h", label: "Hired", value: me.hires.n, tone: "ak-c-accent" },
        ]} />
      ) : <p className="ak-empty">Your figures could not be read just now.</p>}
    </Card>
  );
}

function HubGhost(): JSX.Element {
  return (
    <div className="ak" aria-hidden="true">
      <div className="ak-kpis">{[0, 1, 2, 3].map((i) => <Ghost key={i} h={112} />)}</div>
      <div className="ak-row is-2-1"><Ghost h={320} /><Ghost h={320} /></div>
      <Ghost h={300} />
      <Ghost h={300} />
    </div>
  );
}
