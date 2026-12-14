import { ArrowSquareOut } from "@phosphor-icons/react";
import { useCallback } from "react";
import { filtersKey, filtersToParams, shortDay } from "../analyticsFilters";
import { getCampaignReport, type CampaignPerson, type CampaignReport } from "../api/analyticsPages";
import { campaignLink } from "../nav";
import { Btn } from "./Btn";
import { Block } from "./charts";
import { reportFixture } from "./fixtures/world";
import { fmt } from "./format";
import { FilterBar } from "./FilterBar";
import {
  Big, Card, Columns, Facts, Ghost, HBars, Kpis, Legend, List, pctOf, slotLabel, Split, Table, Who, type Column,
} from "./kit";
import { PageFrame } from "./PageFrame";
import { againstWords, periodWords } from "./scope";
import type { TermId } from "./terms";
import { useAnalyticsRead } from "./useAnalyticsRead";
import { useAnalyticsUrl } from "./useAnalyticsUrl";

/**
 * One campaign's analytics (owner, 14 Dec 2026: "a campaign-specific analytics page"). What came of it in the period,
 * where its people drop, who worked on it and how much each of them reached out on every channel (a row opens that
 * recruiter's page), its sources, how long people sit in each step against the workspace, and who has waited longest.
 * The campaign rides in `id`; the filter bar keeps the period and the recruiter.
 */

const TERMS: readonly TermId[] = ["hires", "interviews", "replies", "contacted", "stepRatio", "waiting"];
const STAGE: Readonly<Record<string, string>> = { shortlisted: "Shortlisted", outreach: "Outreach", interviewing: "Interviewing", hired: "Hired" };
const MILESTONE: Readonly<Record<string, string>> = { opened: "Opened", firstShortlist: "First shortlist", firstContact: "First contact", firstHire: "First hire", filled: "Filled" };
const TONES = ["ak-c-accent", "ak-c-slate", "ak-c-line", "ak-c-quiet"];

export function CampaignAnalyticsPage(): JSX.Element {
  const url = useAnalyticsUrl("analytics-campaign");
  const { filters, standing } = url;
  const id = url.param("id");
  const q = filtersToParams({ ...filters, campaignId: null });
  const key = `campaign/${id}?${filtersKey({ ...filters, campaignId: null })}`;
  const read = useAnalyticsRead<CampaignReport>(
    key,
    useCallback((signal: AbortSignal) => getCampaignReport(id, q, { signal }), [key]), // eslint-disable-line react-hooks/exhaustive-deps
    () => reportFixture(id, filters, standing),
  );
  const d = read.data;
  const c = d?.campaign ?? null;
  const personHref = (p: CampaignPerson) => (p.userId && url.seesTeam ? url.href("analytics-person", { userId: p.userId }) : null);

  const bar = (
    <FilterBar
      filters={{ ...filters, campaignId: null }}
      onChange={(f) => url.setFilters({ ...f, campaignId: null })}
      canPickPerson={url.canPickPerson}
      withView={standing === "recruiter"}
      against={againstWords(d?.period, filters)}
      campaign={false}
    />
  );

  return (
    <PageFrame
      title={c?.name ?? (d ? "Campaign not found" : "A campaign")}
      back={{ href: url.href("analytics-campaigns"), label: "Campaigns" }}
      under={c ? `${c.client ? `${c.client} · ` : ""}owned by ${c.ownerName ?? "nobody"} · open ${fmt(c.daysOpen)} days${c.status === "closed" ? " · closed" : ""}` : null}
      summary={d?.figures && c ? `${periodWords(filters)}: ${fmt(d.figures.found.n)} found, ${fmt(d.figures.interviews.n)} moved to interview, ${fmt(c.progress.hired)} of ${fmt(c.progress.target)} hired so far.` : undefined}
      actions={c ? <Btn icon={ArrowSquareOut} href={campaignLink(c.campaignId)}>Open the campaign</Btn> : null}
      bar={bar}
      terms={TERMS}
      readAt={read.at}
      onRefresh={read.retry}
      busy={read.dim}
      scrollKey={key}
      ready={!!d}
    >
      {!id ? (
        <p className="ak-empty">Pick a campaign from Campaigns.</p>
      ) : read.failed ? (
        <Block what="this campaign" title="Campaign" state={{ failed: true }} onRetry={read.retry} skeleton={null} height={240} />
      ) : !d ? (
        <div className="ak"><div className="ak-kpis">{[0, 1, 2, 3].map((i) => <Ghost key={i} h={112} />)}</div><Ghost h={320} /><Ghost h={260} /></div>
      ) : !c ? (
        <p className="ak-empty">This campaign is not one you can see, or it was removed.</p>
      ) : (
        <CampaignBody d={d} personHref={personHref} />
      )}
    </PageFrame>
  );
}

function CampaignBody({ d, personHref }: { d: CampaignReport; personHref: (p: CampaignPerson) => string | null }): JSX.Element {
  const c = d.campaign!;
  const f = d.figures;
  const steps = d.funnel?.steps ?? [];
  const o = d.outreach;
  const wa = o?.channels.whatsapp;
  const showWa = !!wa?.connected;
  const trend = d.trend;
  const sum = (k: keyof Omit<CampaignPerson, "userId" | "name">) => d.people.reduce((t, p) => t + (p[k] ?? 0), 0);

  const columns: Array<Column<CampaignPerson>> = [
    { id: "name", label: "Recruiter", sort: (p) => p.name, cell: (p) => <Who name={p.name} href={personHref(p)} sub={p.userId === c.ownerId ? "owns it" : undefined} />, foot: "Everyone" },
    { id: "short", label: "Shortlisted", num: true, sort: (p) => p.shortlisted, cell: (p) => fmt(p.shortlisted), foot: fmt(sum("shortlisted")) },
    { id: "emails", label: "Emails", num: true, sort: (p) => p.emails, cell: (p) => fmt(p.emails), foot: fmt(sum("emails")) },
    { id: "calls", label: "Calls", num: true, sort: (p) => p.calls, cell: (p) => fmt(p.calls), foot: fmt(sum("calls")) },
    ...(showWa ? [{ id: "wa", label: "WhatsApp", num: true, sort: (p: CampaignPerson) => p.whatsapp ?? 0, cell: (p: CampaignPerson) => fmt(p.whatsapp ?? 0), foot: fmt(sum("whatsapp")) }] : []),
    { id: "int", label: "Interviews", num: true, sort: (p) => p.interviews, cell: (p) => fmt(p.interviews), foot: fmt(sum("interviews")) },
    { id: "hires", label: "Hires", num: true, sort: (p) => p.hires, cell: (p) => <span className={p.hires ? undefined : "is-muted"}>{fmt(p.hires)}</span>, foot: fmt(sum("hires")) },
  ];

  return (
    <div className="ak">
      <Kpis items={[
        { label: "Hired so far", value: c.progress.hired, of: c.progress.target || null, note: c.progress.hired >= c.progress.target && c.progress.target > 0 ? "plan met" : `${fmt(Math.max(0, c.progress.target - c.progress.hired))} still to hire`, warn: false },
        { label: "Moved to interview", value: f?.interviews.n ?? "–", prev: f?.interviews.prev, note: "in the period" },
        { label: "Answered", value: f?.replies.n ?? "–", prev: f?.replies.prev, note: f ? `of ${fmt(f.replies.contacted)} contacted` : undefined },
        { label: "People found", value: f?.found.n ?? "–", prev: f?.found.prev, pct: true, note: `${fmt(c.inProgress)} in progress now` },
      ]} />

      <div className="ak-row is-2-1">
        <Card title="Who worked on it" flush bare>
          <Table label="Who worked on this campaign" rows={d.people} columns={columns} rowKey={(p) => p.userId ?? p.name} hrefOf={personHref} initialSort={{ id: "emails", dir: "desc" }} foot={d.people.length > 1} empty="Nobody worked on it in this period." />
        </Card>
        <Card title="From found to hired">
          {steps.length ? (
            <HBars max={steps[0]!.n} items={steps.map((s, i) => ({ id: s.id, label: s.label, value: s.n, sub: i ? pctOf(s.n, steps[i - 1]!.n, 5) : undefined, tone: s.id === "hired" ? "ak-c-accent" : "ak-c-slate" }))} />
          ) : <p className="ak-empty">Nothing moved in this period.</p>}
        </Card>
      </div>

      <div className="ak-row is-2-1">
        <Card title="Outreach on this campaign">
          {o ? (
            <>
              <Big value={o.all.sent} prev={o.all.previous.sent} pct unit="sent" />
              <HBars
                max={Math.max(o.channels.email.sent, o.channels.calls.placed, showWa ? wa!.sent : 0)}
                items={[
                  { id: "e", label: "Emails", value: o.channels.email.sent, sub: `${fmt(o.channels.email.replied)} replied`, tone: "ak-c-email" },
                  { id: "c", label: "Calls", value: o.channels.calls.placed, sub: `${fmt(o.channels.calls.connected)} picked up`, tone: "ak-c-calls" },
                  ...(showWa ? [{ id: "w", label: "WhatsApp", value: wa!.sent, sub: `${fmt(wa!.replied)} replied`, tone: "ak-c-whatsapp" }] : []),
                ]}
              />
              {!showWa && <p className="ak-note">WhatsApp is not connected yet.</p>}
              <Facts items={[
                { label: "Shortlisted, never contacted", value: fmt(o.gaps.notContacted) },
                { label: "Emails with no follow-up", value: fmt(o.gaps.noFollowUp) },
              ]} />
            </>
          ) : <p className="ak-empty">Outreach could not be read just now.</p>}
        </Card>
        <Card title="Interviews and hires">
          {trend && trend.points.length ? (
            <>
              <Legend items={[{ label: "Interviews", tone: "ak-c-slate" }, { label: "Hires", tone: "ak-c-accent" }]} />
              <Columns
                height={120}
                showTop="none"
                every={trend.points.length > 8 ? 2 : 1}
                label="Interviews and hires over the period"
                series={[{ id: "i", label: "Interviews", tone: "ak-c-slate" }, { id: "h", label: "Hires", tone: "ak-c-accent" }]}
                points={trend.points.map((p) => ({ key: p.start, label: slotLabel(p.start, trend.grain), tip: trend.grain === "week" ? `Week of ${slotLabel(p.start, "week")}` : slotLabel(p.start, "day"), values: [p.interviews, p.hires] }))}
              />
            </>
          ) : <p className="ak-empty">No interviews or hires in this period.</p>}
        </Card>
      </div>

      <div className="ak-row is-3">
        <Card title="Where people came from">
          {d.sourcing && d.sourcing.bySource.some((s) => s.found > 0)
            ? <Split items={d.sourcing.bySource.map((s, i) => ({ id: s.source, label: s.label, value: s.found, tone: TONES[i] ?? "ak-c-quiet" }))} />
            : <p className="ak-empty">Nobody found in this period.</p>}
          {d.sourcing?.bought != null && <p className="ak-note">{fmt(d.sourcing.bought)} profiles bought.</p>}
        </Card>
        <Card title="Days in each step">
          {d.stageTime.length ? (
            <Facts items={d.stageTime.map((s) => ({
              label: STAGE[s.stage] ?? s.stage,
              value: s.median.days == null ? "–" : `${fmt(s.median.days)} days${s.workspace.days != null ? ` · usually ${fmt(s.workspace.days)}` : ""}`,
            }))} />
          ) : <p className="ak-empty">Not enough moves yet.</p>}
        </Card>
        <Card title="Milestones">
          <Facts items={d.milestones.map((m) => ({ label: MILESTONE[m.id] ?? m.id, value: m.at ? `${shortDay(m.at)} · day ${fmt(m.daysFromOpening ?? 0)}` : <span className="is-muted">not yet</span> }))} />
        </Card>
      </div>

      {d.waitingLongest.length > 0 && (
        <Card title="Waiting longest" flush>
          <List items={d.waitingLongest.slice(0, 6).map((w) => ({
            id: w.campaignCandidateId,
            title: w.name,
            sub: `${STAGE[w.stage] ?? w.stage}${w.step ? ` · ${w.step}` : ""}${w.ownerName ? ` · ${w.ownerName}` : ""}`,
            subTone: w.pastThreshold ? "warn" as const : undefined,
            value: `${w.days} days`,
          }))} />
        </Card>
      )}
    </div>
  );
}
