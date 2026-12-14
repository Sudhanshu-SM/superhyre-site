import type { Filters } from "../../analyticsFilters";
import type { CallsFull, OutreachAnalytics, OutreachExtras, PersonAnalytics, PersonWeeklyFull } from "../../api/analytics";
import type { CampaignChoice } from "../../CallSheet";
import { duration, fmt } from "../format";
import {
  Big, Card, Columns, Facts, Ghost, HBars, Kpis, Legend, List, Meter, Named, pctOf, slotLabel, Split, Strip, Table, Two,
  type Column,
} from "../kit";
import type { Read } from "../useAnalyticsRead";
import { PersonDetails } from "./PersonBody";
import "./person.css";

/**
 * One recruiter's page (and My work), in the kit: five big numbers, their calls and emails over the period beside
 * what came of their people, the campaigns they work on (a row opens the campaign's page), what they look after now
 * and their tasks; then the records: every call, emails, people moved, and their work day by day.
 */

type Camp = PersonAnalytics["campaigns"][number];
const HEALTH: Readonly<Record<string, string>> = {
  filled: "filled", not_started: "not started", no_contact: "nobody contacted", quiet: "quiet", thin: "running thin", long_open: "open a long time", moving: "moving",
};

export function PersonView({ data, mine, who, filters, weekly, calls, outreach, campaigns, hrefCampaign }: {
  data: PersonAnalytics;
  mine: boolean;
  who: string;
  filters: Filters;
  weekly: Read<PersonWeeklyFull>;
  calls: Read<CallsFull>;
  outreach: Read<OutreachAnalytics & OutreachExtras>;
  campaigns: readonly CampaignChoice[];
  hrefCampaign: (campaignId: string) => string;
}): JSX.Element {
  const s = data.stats;
  const m = data.moves;
  const reach = s.emails.sent + s.calls.placed;
  const reachPrev = (s.prev?.emailsSent ?? 0) + (s.prev?.callsPlaced ?? 0);
  const w = weekly.data;
  const grain = w?.grain ?? "week";
  const o = outreach.data;
  const sourced = s.sourced ?? 0;

  const campCols: Array<Column<Camp>> = [
    { id: "name", label: "Campaign", sort: (c) => c.name, cell: (c) => <Named name={c.name} href={hrefCampaign(c.campaignId)} sub={`${c.client ? `${c.client} · ` : ""}${c.role === "owner" ? "owns it" : "on the team"}`} /> },
    { id: "short", label: "Shortlisted", num: true, sort: (c) => c.mine.shortlisted, cell: (c) => fmt(c.mine.shortlisted) },
    { id: "emails", label: "Emails", num: true, sort: (c) => c.mine.emails, cell: (c) => fmt(c.mine.emails) },
    { id: "calls", label: "Calls", num: true, sort: (c) => c.mine.calls, cell: (c) => fmt(c.mine.calls) },
    { id: "int", label: "Interviews", num: true, sort: (c) => c.mine.interviews, cell: (c) => fmt(c.mine.interviews) },
    { id: "hires", label: "Their hires", num: true, sort: (c) => c.mine.hires, cell: (c) => <span className={c.mine.hires ? undefined : "is-muted"}>{fmt(c.mine.hires)}</span> },
    {
      id: "progress", label: "Campaign hired", num: true, sort: (c) => (c.progress.target ? c.progress.hired / c.progress.target : 0),
      cell: (c) => <Two n={<Meter n={c.progress.hired} of={c.progress.target} />} sub={c.health ? HEALTH[c.health.word] : undefined} tone={c.health?.word === "quiet" ? "warn" : c.health?.word === "filled" ? "good" : undefined} />,
    },
  ];

  return (
    <div className="ak axp2">
      <Kpis items={[
        { label: "Sourced", value: sourced, prev: s.sourcedPrev, pct: true, note: "found by searches they ran" },
        { label: "Shortlisted", value: m.shortlisted, prev: s.prev?.shortlisted, note: `${fmt(m.rejected)} rejected` },
        { label: "Reached out", value: reach, prev: reachPrev, pct: true, note: `${fmt(s.emails.sent)} emails, ${fmt(s.calls.placed)} calls` },
        { label: "Moved to interview", value: m.interviews, prev: s.prev?.interviews, note: `${fmt(m.meetingsBooked)} interviews booked` },
        { label: "Hired", value: m.hires, prev: s.prev?.hires, note: m.offers ? `${fmt(m.offers)} offers made` : "no offers yet" },
      ]} />

      <div className="ak-row is-2-1">
        <Card title="Calls and emails" flush>
          <div className="axp2-chart">
            <div className="axp2-chart-h">
              <Big value={reach} prev={reachPrev} pct unit="reached out" />
              <Legend items={[{ label: "Emails", tone: "ak-c-email", value: fmt(s.emails.sent) }, { label: "Calls", tone: "ak-c-calls", value: fmt(s.calls.placed) }]} />
            </div>
            {w ? (
              <Columns
                height={150}
                showTop="none"
                every={w.points.length > 10 ? 2 : 1}
                label="Emails and calls over the period"
                series={[{ id: "email", label: "Emails", tone: "ak-c-email" }, { id: "calls", label: "Calls", tone: "ak-c-calls" }]}
                points={w.points.map((p) => ({ key: p.start, label: slotLabel(p.start, grain), tip: grain === "week" ? `Week of ${slotLabel(p.start, "week")}` : slotLabel(p.start, "day"), values: [p.emails, p.calls] }))}
              />
            ) : weekly.failed ? <p className="ak-empty">The weeks could not be read just now.</p> : <Ghost h={170} />}
          </div>
          <Strip items={[
            { label: "Email replies", value: pctOf(s.emails.replied, s.emails.sent, 5), sub: `${fmt(s.emails.replied)} of ${fmt(s.emails.sent)}`, tone: "ak-c-email" },
            { label: "Calls picked up", value: pctOf(s.calls.connected, s.calls.placed, 5), sub: `${fmt(s.calls.connected)} of ${fmt(s.calls.placed)}`, tone: "ak-c-calls" },
            { label: "Talk time", value: duration(s.calls.talkSeconds), sub: calls.data?.medianSeconds ? `usually ${duration(calls.data.medianSeconds)} a call` : "on connected calls" },
            { label: "Waiting on a reply", value: o ? fmt(o.waiting) : "–", sub: o?.timeToReply.hours != null ? `replies come in about ${fmt(o.timeToReply.hours)} h` : "emails sent, no reply yet" },
          ]} />
        </Card>
        <Card title="From sourced to hired">
          <HBars
            max={Math.max(sourced, m.shortlisted)}
            items={[
              ...(sourced ? [{ id: "src", label: "Sourced", value: sourced }] : []),
              { id: "sl", label: "Shortlisted", value: m.shortlisted, sub: sourced ? pctOf(m.shortlisted, sourced, 5) : undefined },
              { id: "ct", label: "Contacted", value: m.contacted, sub: pctOf(m.contacted, m.shortlisted, 5) },
              { id: "iv", label: "Interviewing", value: m.interviews, sub: pctOf(m.interviews, m.contacted, 5) },
              { id: "of", label: "Offer", value: m.offers },
              { id: "hd", label: "Hired", value: m.hires, tone: "ak-c-accent" },
            ]}
          />
          <p className="ak-note">Each share is of the step above. {fmt(m.rejected)} rejected in all.</p>
        </Card>
      </div>

      <Card title={mine ? "Your campaigns" : "Campaigns"} flush bare>
        <Table label="Campaigns they work on" rows={data.campaigns} columns={campCols} rowKey={(c) => c.campaignId} hrefOf={(c) => hrefCampaign(c.campaignId)} initialSort={{ id: "emails", dir: "desc" }} empty="Not on any campaign." />
      </Card>

      {!data.person.former && (
        <div className="ak-row is-3">
          <Card title="Looking after now">
            <Big value={s.load.inProgress} unit="people" />
            <Split items={[
              { id: "sl", label: "Shortlisted", value: data.loadByStage.shortlisted, tone: "ak-c-quiet" },
              { id: "out", label: "Outreach", value: data.loadByStage.outreach, tone: "ak-c-slate" },
              { id: "int", label: "Interviewing", value: data.loadByStage.interviewing, tone: "ak-c-accent" },
            ]} />
            {s.load.waiting > 0 && <p className="ak-note is-warn">{fmt(s.load.waiting)} waiting longer than they should.</p>}
          </Card>
          <Card title="Waiting longest" flush>
            <List
              empty="Nobody is waiting."
              items={data.waitingLongest.slice(0, 4).map((x) => ({
                id: x.campaignCandidateId,
                title: x.name,
                sub: `${x.campaign} · ${x.step ?? x.stage}`,
                value: <span className={x.pastThreshold ? "axp2-days is-warn" : "axp2-days"}>{x.days} days</span>,
              }))}
            />
          </Card>
          <Card title="Tasks">
            <Facts items={[
              { label: "Due", value: fmt(data.tasks.due) },
              { label: "Done on time", value: `${fmt(data.tasks.onTime)} · ${pctOf(data.tasks.onTime, data.tasks.due, 1)}` },
              { label: "Overdue now", value: <span className={data.tasks.overdue ? "axp2-days is-warn" : undefined}>{fmt(data.tasks.overdue)}</span> },
            ]} />
            {data.tasks.open[0] && <p className="ak-note">Next: {data.tasks.open[0].title}</p>}
          </Card>
        </div>
      )}

      <PersonDetails data={data} mine={mine} who={who} filters={filters} calls={calls} outreach={outreach} campaigns={campaigns} />
    </div>
  );
}
