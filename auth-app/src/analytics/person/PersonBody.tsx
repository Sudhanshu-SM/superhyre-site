import {
  ArrowBendUpLeft, ArrowClockwise, ArrowRight, ArrowsDownUp, CalendarBlank, CheckSquare, EnvelopeSimple, Export,
  Hourglass, NotePencil, Phone, PhoneCall, PhoneOutgoing, PhoneSlash, PhoneX, Play, Prohibit, Trophy, UserPlus, Voicemail,
  WarningCircle, type Icon,
} from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import type { Filters } from "../../analyticsFilters";
import { getPersonActivity, getPersonMoves, type ActivityKind, type CallsFull, type MoveRow, type OutreachAnalytics, type OutreachExtras, type PersonAnalytics, type PersonWeeklyFull, type WorkItem } from "../../api/analytics";
import { filtersToParams } from "../../analyticsFilters";
import { listCalls, type CallOutcome, type CallRow } from "../../api/calls";
import { listActivity, type ActivityRow } from "../../api/outreachActivity";
import { CallSheet, type CampaignChoice } from "../../CallSheet";
import { candidateHref, OUTCOME_LABEL } from "../../callsView";
import { STATUS_LABEL } from "../../outreachActivityView";
import { saveSection } from "../../sectionState";
import { Shimmer } from "../../components/Shimmer";
import { Btn } from "../Btn";
import { activityFixture, movesFixture, personOfId } from "../fixtures";
import { count, dayHeading, dayText, duration, firstName, fmt, timeText } from "../format";
import type { FrameSection } from "../PageFrame";
import { thesePeriod } from "../scope";
import type { TermId } from "../terms";
import { usePagedRead, useInView, type Read } from "../useAnalyticsRead";
import { Avatar, Big, Card, HBars, List, pctOf, Search, Seg, Split, Strip, Table, Who, type Column, type HBarItem } from "../kit";
import { dayKey, dayOfQuery, hasWords, sampleCalls } from "../records";
import { itemText, KIND_FILTERS } from "./words";

/**
 * The body of a person's page (plan 11.3), in page order: the sentence, the outcome figures, from effort to outcome, week
 * by week, calls, emails, people moved, interviews, looking after now, tasks, campaigns and what they worked on. Each
 * block reads its own figures and fails alone; the long lists are read a page at a time once scrolled to. What a later
 * phase adds (sourcing decisions, follow-up gaps, sent to the client, when people pick up before 30 calls) is absent,
 * never a zero.
 */

export const PERSON_SECTIONS: readonly FrameSection[] = [
  { id: "overview", label: "Overview" },
  { id: "calls", label: "Calls" },
  { id: "emails", label: "Emails and WhatsApp" },
  { id: "moved", label: "People moved" },
  { id: "load", label: "Looking after now" },
  { id: "tasks", label: "Tasks" },
  { id: "campaigns", label: "Campaigns" },
  { id: "worked", label: "What they worked on" },
];

export const PERSON_TERMS: readonly TermId[] = [
  "hires", "interviews", "shortlisted", "load", "waiting", "touches", "answered", "stepRatio", "typical", "callsPlaced",
  "connectRate", "conversations", "talkTime", "callOutcome", "replyRate", "touchNumber", "timeToFirstReply", "awaitingReply",
  "contacted", "offers", "rejected", "meetingsBooked", "taskOnTime", "overdueTask", "inProgress", "health",
];

type Range = { from: string; to: string };

/** The records under a person's summary: calls, emails, people moved and what they worked on, all in the kit. */
export function PersonDetails({ data, mine, who, filters, calls, outreach, campaigns }: {
  data: PersonAnalytics;
  mine: boolean;
  who: string;
  filters: Filters;
  calls: Read<CallsFull>;
  outreach: Read<OutreachAnalytics & OutreachExtras>;
  campaigns: readonly CampaignChoice[];
}): JSX.Element {
  const range: Range = { from: data.period.from, to: data.period.to };
  const [openCall, setOpenCall] = useState<CallRow | null>(null);
  const first = mine ? "You" : firstName(data.person.name);
  return (
    <>
      <div className="ak-row">
        <CallsCard calls={calls} quiet={thesePeriod(filters)} />
        <EmailsCard who={who} outreach={outreach} range={range} />
      </div>
      <CallsTable who={who} name={data.person.name} calls={calls} range={range} campaignId={filters.campaignId ?? null} onOpen={setOpenCall} />
      <Moved data={data} who={who} filters={filters} />
      <Worked who={who} filters={filters} first={first} range={range} onCall={setOpenCall} />
      {openCall && <CallSheet id={openCall.id} hint={openCall} campaigns={campaigns} onClose={() => setOpenCall(null)} />}
    </>
  );
}

const Shim = ({ h }: { h: number }) => <Shimmer h={h} />;

function Failed({ what, onRetry }: { what: string; onRetry: () => void }): JSX.Element {
  return (
    <div className="axp2-failed">
      <span>Couldn't load {what}.</span>
      <Btn icon={ArrowClockwise} onClick={onRetry}>Try again</Btn>
    </div>
  );
}

/* ── calls ── */

const OUTCOME_LOOK: Readonly<Record<string, { icon: Icon; tone: string }>> = {
  connected: { icon: PhoneCall, tone: "ak-c-calls" },
  call_back: { icon: ArrowClockwise, tone: "ak-c-slate" },
  voicemail: { icon: Voicemail, tone: "ak-c-line" },
  no_answer: { icon: PhoneX, tone: "ak-c-quiet" },
  not_interested: { icon: Prohibit, tone: "ak-c-quiet" },
  failed: { icon: PhoneSlash, tone: "ak-c-quiet" },
  in_progress: { icon: PhoneOutgoing, tone: "ak-c-calls" },
};
const outcomeName = (o: string) => OUTCOME_LABEL[o as CallOutcome] ?? o;

function Outcome({ o }: { o: string }): JSX.Element {
  const look = OUTCOME_LOOK[o] ?? { icon: Phone, tone: "ak-c-quiet" };
  const I = look.icon;
  return <span className={`axp2-oc ${look.tone}`}><I size={15} weight="bold" aria-hidden="true" />{outcomeName(o)}</span>;
}

const LENGTH_WORD: Readonly<Record<string, string>> = { under_1: "Under 1 min", m1_5: "1–5 min", m5_15: "5–15 min", over_15: "Longer" };

function CallsCard({ calls, quiet }: { calls: Read<CallsFull>; quiet: string }): JSX.Element {
  const c = calls.data;
  if (calls.failed && !c) return <Card title="Calls"><Failed what="calls" onRetry={calls.retry} /></Card>;
  if (!c) return <Card title="Calls"><Shim h={220} /></Card>;
  const t = c.totals;
  if (t.placed === 0) return <Card title="Calls"><p className="ak-empty">No calls in {quiet}.</p></Card>;
  const outcomes = [...c.outcomes].sort((a, b) => b.n - a.n);
  const lengths = c.lengths && c.lengths.some((l) => l.n > 0) ? c.lengths : null;
  return (
    <Card title="Calls" flush>
      <div className="axp2-in">
        <div className="axp2-big">
          <Big value={t.placed} prev={t.previous?.placed ?? null} pct unit="placed" />
        </div>
        <Split items={outcomes.map((o) => ({ id: o.outcome, label: outcomeName(o.outcome), value: o.n, tone: (OUTCOME_LOOK[o.outcome] ?? { tone: "ak-c-quiet" }).tone }))} />
        {lengths && (
          <div className="axp2-len">
            <span className="axp2-cap">Connected calls, by length</span>
            <HBars items={lengths.map((l) => ({ id: l.id, label: LENGTH_WORD[l.id] ?? l.id, value: l.n, tone: "ak-c-calls" }))} />
          </div>
        )}
      </div>
      <Strip items={[
        { label: "Spoke to", value: pctOf(t.connected, t.placed, 5), sub: `${fmt(t.connected)} of ${fmt(t.placed)}` },
        ...(c.conversations !== null ? [{ label: "Conversations", value: c.conversations, sub: "over a minute" }] : []),
        { label: "Talk time", value: duration(t.talkSeconds), sub: c.medianSeconds ? `usually ${duration(c.medianSeconds)}` : undefined },
      ]} />
    </Card>
  );
}

/** "Today · Mon 14 Dec", "Yesterday · Sun 13 Dec", "Friday 11 December". */
function DayLabel({ iso }: { iso: string }): JSX.Element {
  const k = dayKey(iso);
  const today = dayKey(new Date().toISOString());
  const yest = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  const near = k === today ? "Today" : k === yest ? "Yesterday" : null;
  return near ? <><b>{near}</b> · {dayText(k)}</> : <b>{dayHeading(k)}</b>;
}

const inRange = (day: string, range: Range) => day >= range.from.slice(0, 10) && day <= range.to.slice(0, 10);

function CallsTable({ who, name, calls, range, campaignId, onOpen }: {
  who: string; name: string; calls: Read<CallsFull>; range: Range; campaignId: string | null; onOpen: (r: CallRow) => void;
}): JSX.Element | null {
  const [ref, seen] = useInView<HTMLDivElement>();
  const [q, setQ] = useState("");
  const day = dayOfQuery(q);
  const words = day ? "" : q.trim();
  const off = !!day && !inRange(day, range);
  const span = day ? { from: day, to: day } : { from: range.from.slice(0, 10), to: range.to.slice(0, 10) };
  const has = !!calls.data && calls.data.totals.placed > 0;
  const hay = (c: CallRow) => [c.candidate?.name, c.candidate?.title, c.campaign?.name, c.phone, OUTCOME_LABEL[c.outcome], c.summary, c.preview];
  const list = usePagedRead<CallRow>(
    `calls/${who}/${span.from}/${span.to}/${campaignId ?? ""}/${words}`,
    (cursor) => listCalls({ callerId: who, from: span.from, to: span.to, ...(campaignId ? { campaignId } : {}), ...(words ? { q: words } : {}) }, { limit: 25, cursor })
      .then((r) => ({ rows: r.calls, next: r.nextCursor, total: r.total })),
    () => {
      const rows = sampleCalls(who, name, range, calls.data ?? null)
        .filter((c) => (!day || dayKey(c.at) === day) && (!campaignId || c.campaign?.id === campaignId) && (!words || hasWords(hay(c), words)));
      return { rows, next: null, total: rows.length };
    },
    seen && has && !off,
  );
  if (calls.data && !has) return null;
  const rows = words ? list.rows.filter((c) => hasWords(hay(c), words)) : list.rows;
  const total = words ? rows.length : list.total ?? rows.length;
  const columns: ReadonlyArray<Column<CallRow>> = [
    { id: "who", label: "Person", cell: (r) => <Who name={r.candidate?.name ?? "Unknown number"} sub={r.campaign?.name ?? "Not on a campaign"} /> },
    { id: "phone", label: "Number", width: 170, cell: (r) => <span className="axp2-num">{r.phone || "–"}</span> },
    { id: "time", label: "Time", width: 90, cell: (r) => <span className="axp2-num">{timeText(r.at)}</span> },
    { id: "outcome", label: "Outcome", width: 150, cell: (r) => <Outcome o={r.outcome} /> },
    {
      id: "len", label: "Length", num: true, width: 124,
      cell: (r) => <span className="axp2-len-c">{r.hasRecording && <Play size={11} weight="fill" aria-label="Recorded" />}{r.durationSeconds ? duration(r.durationSeconds) : "–"}</span>,
    },
    { id: "note", label: "Notes", width: 320, cell: (r) => <span className="axp2-note">{r.summaryState === "pending" ? "Summarising…" : r.summary ?? r.preview ?? ""}</span> },
  ];
  return (
    <div ref={ref}>
      <Card
        title="Every call"
        flush
        bare
        action={<>
          <span className="ak-count"><b>{fmt(off ? 0 : total)}</b> {total === 1 ? "call" : "calls"}{day && !off ? ` on ${dayText(day)}` : ""}</span>
          <Search value={q} onChange={setQ} placeholder="Name, number, outcome or a date" label="Search the calls" />
        </>}
      >
        {off ? <p className="ak-empty">{dayText(day!)} is outside the dates picked above.</p>
          : list.failed ? <Failed what="the calls" onRetry={list.retry} />
          : list.loading && list.rows.length === 0 ? <div className="axp2-in"><Shim h={240} /></div>
          : (
            <Table
              label="Every call, newest first, by day"
              rows={rows}
              columns={columns}
              rowKey={(r) => r.id}
              onRow={onOpen}
              groupOf={(r) => ({ key: dayKey(r.at), label: <DayLabel iso={r.at} /> })}
              scroll={560}
              onEnd={list.more ? list.loadMore : undefined}
              loadingMore={list.loading && list.rows.length > 0}
              empty={q ? "No calls match that search." : "No calls in this period."}
            />
          )}
      </Card>
    </div>
  );
}

/* ── emails ── */

const EMAIL_LOOK: Readonly<Record<string, { icon: Icon; tone: string; word: string }>> = {
  replied: { icon: ArrowBendUpLeft, tone: "ak-c-whatsapp", word: "Replied" },
  waiting: { icon: Hourglass, tone: "ak-c-quiet", word: "Waiting" },
  bounced: { icon: WarningCircle, tone: "ak-c-email", word: "Not delivered" },
};

function EmailsCard({ who, outreach, range }: { who: string; outreach: Read<OutreachAnalytics & OutreachExtras>; range: Range }): JSX.Element {
  const [ref, seen] = useInView<HTMLDivElement>();
  const o = outreach.data;
  const list = usePagedRead<ActivityRow>(
    `emails/${who}/${range.from}/${range.to}`,
    (cursor) => listActivity({ channel: "email", person: who, from: range.from, to: range.to }, { limit: 25, cursor }).then((r) => ({ rows: r.rows, next: r.nextCursor, total: r.total })),
    () => { const f = emailFixture(who); const rows = f.rows.filter((r) => inRange(dayKey(r.at), range)); return { ...f, rows, total: rows.length }; },
    seen && !!o && o.totals.sent > 0,
  );
  if (outreach.failed && !o) return <Card title="Emails"><Failed what="emails" onRetry={outreach.retry} /></Card>;
  if (!o) return <Card title="Emails"><Shim h={220} /></Card>;
  if (o.totals.sent === 0) return <Card title="Emails"><p className="ak-empty">No emails in this period.</p></Card>;
  const openThread = (r: ActivityRow) => {
    saveSection("outreach", { tab: "email", q: r.candidateName ?? "", status: "", preset: "any", custom: { from: "", to: "" }, person: "", offset: 0, size: 25 });
    window.location.hash = "#/outreach";
  };
  const touches = o.byTouch ?? [];
  return (
    <Card title="Emails" flush>
      <div className="axp2-in" ref={ref}>
        <div className="axp2-big">
          <Big value={o.totals.sent} unit="sent" />
        </div>
        {touches.length > 0 && (
          <div className="axp2-len">
            <span className="axp2-cap">Replies, by email in the thread</span>
            <HBars
              max={Math.max(1, ...touches.map((t) => t.sent))}
              items={touches.map((t) => ({
                id: t.touch,
                label: t.touch === "first" ? "First email" : t.touch === "second" ? "Follow-up 1" : "Later",
                value: t.replied,
                sub: `of ${fmt(t.sent)}`,
                tone: "ak-c-email",
              }))}
            />
          </div>
        )}
      </div>
      {list.rows.length > 0 && (
        <div className="axp2-list">
          <List items={list.rows.slice(0, 3).map((r) => {
            const look = EMAIL_LOOK[r.status] ?? { icon: EnvelopeSimple, tone: "ak-c-quiet", word: STATUS_LABEL[r.status] ?? r.status };
            const I = look.icon;
            return {
              id: r.id,
              lead: <Avatar name={r.candidateName ?? "?"} />,
              title: r.candidateName ?? "Someone",
              sub: [r.subject, dayText(r.at)].filter(Boolean).join(" · "),
              value: <span className={`axp2-oc ${look.tone}`}><I size={14} weight="bold" aria-hidden="true" />{look.word}</span>,
              onOpen: () => openThread(r),
            };
          })} />
        </div>
      )}
      <Strip items={[
        { label: "Replies", value: pctOf(o.reply.n, o.reply.of, 5), sub: `${fmt(o.reply.n)} of ${fmt(o.reply.of)}` },
        { label: "First reply", value: o.timeToReply.hours != null ? `${fmt(Math.round(o.timeToReply.hours))} h` : "–", sub: "typical wait" },
        { label: "Waiting", value: o.waiting, sub: "no reply yet" },
      ]} />
    </Card>
  );
}

/* ── people moved ── */

const STAGE_WORD: Readonly<Record<string, string>> = { shortlisted: "Shortlisted", outreach: "Outreach", interviewing: "Interviewing", hired: "Hired", passed: "Rejected" };
const stageName = (s: string | null) => (s ? STAGE_WORD[s] ?? s : "Added");
const stageTone = (s: string) => (s === "hired" || s === "Hired" ? "is-good" : s === "passed" || s === "Rejected" ? "is-off" : "");

function Moved({ data, who, filters }: { data: PersonAnalytics; who: string; filters: Filters }): JSX.Element {
  const [ref, seen] = useInView<HTMLDivElement>();
  const [q, setQ] = useState("");
  const m = data.moves;
  const range: Range = { from: data.period.from, to: data.period.to };
  const params = filtersToParams({ ...filters, userId: null });
  const list = usePagedRead<MoveRow>(
    `moves/${who}/${data.period.from}/${data.period.to}/${filters.campaignId ?? ""}`,
    (cursor) => getPersonMoves(who, { ...params, ...(cursor ? { cursor } : {}), limit: 25 }).then((r) => ({ rows: r.moves, next: r.nextCursor })),
    () => { const f = movesFixture(who, filters); return { rows: f.moves.filter((x) => inRange(dayKey(x.at), range) && (!filters.campaignId || x.campaignId === filters.campaignId)), next: null }; },
    seen,
  );
  const day = dayOfQuery(q);
  const words = day ? "" : q.trim();
  const rows = list.rows.filter((r) => (!day || dayKey(r.at) === day) && (!words || hasWords([r.name, r.campaign, stageName(r.from), stageName(r.to), r.reason], words)));
  const steps: HBarItem[] = [
    { id: "shortlisted", label: "Shortlisted", value: m.shortlisted, tone: "ak-c-slate" },
    { id: "contacted", label: "Contacted", value: m.contacted, tone: "ak-c-slate" },
    { id: "interviews", label: "Interview", value: m.interviews, tone: "ak-c-slate" },
    { id: "offers", label: "Offer", value: m.offers, tone: "ak-c-slate" },
    { id: "hires", label: "Hired", value: m.hires, tone: "ak-c-accent" },
    { id: "rejected", label: "Rejected", value: m.rejected, tone: "ak-c-quiet" },
  ];
  const columns: ReadonlyArray<Column<MoveRow>> = [
    { id: "who", label: "Person", cell: (r) => <Who name={r.name ?? "Someone you can't see"} href={r.name ? candidateHref(r.candidateId) : null} sub={r.campaign} /> },
    {
      id: "move", label: "Move", width: 320,
      cell: (r) => (
        <span className="axp2-move">
          <span className="axp2-move-l">
            <span className="axp2-from">{stageName(r.from)}</span>
            <ArrowRight size={12} aria-hidden="true" />
            <b className={stageTone(r.to)}>{stageName(r.to)}</b>
          </span>
          {r.reason && <small>{r.reason}</small>}
        </span>
      ),
    },
  ];
  return (
    <div className="ak-row is-1-2" ref={ref}>
      <Card title="People moved" flush>
        <div className="axp2-in">
          <HBars items={steps} />
        </div>
        {data.meetings.length > 0 && (
          <div className="axp2-list">
            <List items={data.meetings.slice(0, 3).map((x) => ({
              id: `${x.campaignCandidateId}-${x.at}`,
              lead: <span className="axp2-ic"><CalendarBlank size={15} aria-hidden="true" /></span>,
              title: x.name,
              sub: `Interview · ${x.campaign}`,
              value: <span className="axp2-when is-end"><b>{dayText(x.at)}</b><small>{timeText(x.at)}</small></span>,
            }))} />
          </div>
        )}
      </Card>
      <Card
        title="Moves"
        flush
        bare
        action={<>
          <span className="ak-count"><b>{fmt(rows.length)}</b> {rows.length === 1 ? "move" : "moves"}</span>
          <Search value={q} onChange={setQ} placeholder="Name, campaign, step or a date" label="Search the moves" />
        </>}
      >
        {list.failed ? <Failed what="the moves" onRetry={list.retry} />
          : list.loading && list.rows.length === 0 ? <div className="axp2-in"><Shim h={240} /></div>
          : (
            <Table
              label="People moved, newest first, by day"
              rows={rows}
              columns={columns}
              rowKey={(r) => `${r.campaignCandidateId}-${r.at}`}
              hrefOf={(r) => (r.name ? candidateHref(r.candidateId) : null)}
              groupOf={(r) => ({ key: dayKey(r.at), label: <DayLabel iso={r.at} /> })}
              scroll={420}
              onEnd={list.more ? list.loadMore : undefined}
              loadingMore={list.loading && list.rows.length > 0}
              empty={q ? "No moves match that search." : "Nobody moved in this period."}
            />
          )}
      </Card>
    </div>
  );
}

/* ── what they worked on ── */

const KIND_ICON: Readonly<Record<ActivityKind, Icon>> = {
  call: Phone, emails: EnvelopeSimple, reply: ArrowBendUpLeft, move: ArrowsDownUp, shortlist: UserPlus,
  task: CheckSquare, meeting: CalendarBlank, note: NotePencil, export: Export,
};

function Worked({ who, filters, first, range, onCall }: { who: string; filters: Filters; first: string; range: Range; onCall: (r: CallRow) => void }): JSX.Element {
  const [ref, seen] = useInView<HTMLDivElement>();
  const [kind, setKind] = useState<"" | ActivityKind>("");
  const endRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const q = filtersToParams({ ...filters, userId: null });
  const list = usePagedRead(
    `activity/${who}/${JSON.stringify(q)}/${kind}`,
    (cursor) => getPersonActivity(who, { ...q, ...(kind ? { kind } : {}), ...(cursor ? { cursor } : {}) }).then((r) => ({ rows: r.days, next: r.nextCursor })),
    () => {
      const f = activityFixture(who, filters);
      return { rows: f.days.map((d) => ({ ...d, items: kind ? d.items.filter((i) => i.kind === kind || (kind === "emails" && i.kind === "reply")) : d.items })).filter((d) => d.items.length > 0), next: null };
    },
    seen,
  );
  const shown = list.rows.filter((d) => inRange(d.day.slice(0, 10), range));
  const more = useRef(list.loadMore);
  more.current = list.more ? list.loadMore : () => {};
  useEffect(() => {
    const el = endRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more.current(); }, { root: boxRef.current, rootMargin: "160px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown.length]);
  const hint = (i: WorkItem): CallRow => ({
    id: i.callId!, at: i.at ?? new Date().toISOString(), durationSeconds: i.seconds, direction: "outbound",
    outcome: (i.outcome as CallRow["outcome"]) ?? "connected", outcomeText: null, phone: "",
    candidate: null, caller: { id: who, name: first, mine: first === "You" }, campaign: i.campaignId ? { id: i.campaignId, name: i.campaign ?? "", client: null } : null,
    summary: null, preview: null, summaryState: "none", hasRecording: i.hasRecording, hasTranscript: false,
  });
  const title = first === "You" ? "What you worked on" : `What ${first} worked on`;
  return (
    <div ref={ref}>
      <Card
        title={title}
        action={<Seg label="Kind" value={kind} onChange={(v) => setKind(v)} options={KIND_FILTERS} />}
      >
        {list.failed ? <Failed what="the work" onRetry={list.retry} />
          : list.loading && list.rows.length === 0 ? <Shim h={200} />
          : shown.length === 0 ? <p className="ak-empty">Nothing of this kind in {thesePeriod(filters)}.</p>
          : (
            <div className="axp2-tl is-scroll" ref={boxRef}>
              {shown.map((d) => (
                <section key={d.day} className="axp2-day" aria-label={dayHeading(d.day)}>
                  <h3><DayLabel iso={`${d.day.slice(0, 10)}T12:00:00`} /></h3>
                  <ol>
                    {d.items.map((i, n) => <WorkRow key={`${i.kind}-${i.callId ?? i.campaignCandidateId ?? i.campaignId ?? ""}-${n}`} i={i} who={first} onCall={() => onCall(hint(i))} />)}
                  </ol>
                </section>
              ))}
              <div ref={endRef} aria-hidden="true">{list.loading && list.rows.length > 0 ? <Shim h={44} /> : null}</div>
            </div>
          )}
      </Card>
    </div>
  );
}

function WorkRow({ i, who, onCall }: { i: WorkItem; who: string; onCall: () => void }): JSX.Element {
  const I = KIND_ICON[i.kind] ?? NotePencil;
  const text = itemText(i, who);
  const time = i.at && (i.kind === "call" || i.kind === "meeting") ? timeText(i.at) : "";
  const hired = i.kind === "move" && i.to === "Hired";
  const body = (
    <>
      <span className={`axp2-ic${hired ? " is-good" : ""}`}>{hired ? <Trophy size={15} aria-hidden="true" /> : <I size={15} aria-hidden="true" />}</span>
      <span className="axp2-tl-t">{text}</span>
      <span className="axp2-tl-at">{time}</span>
      {i.kind === "call" && i.callId ? <span className="axp2-tl-go">{i.hasRecording ? <Play size={12} weight="fill" aria-label="Recorded" /> : <ArrowRight size={13} aria-hidden="true" />}</span> : <span />}
    </>
  );
  return (
    <li>
      {i.kind === "call" && i.callId
        ? <button type="button" className="axp2-tl-row is-link" onClick={onCall} aria-label={`${text} Open the call.`}>{body}</button>
        : <div className="axp2-tl-row">{body}</div>}
    </li>
  );
}

function emailFixture(who: string): { rows: ActivityRow[]; next: null; total: number } {
  const p = personOfId(who);
  const names = [["Neha Kulkarni", "Re: Backend role", "replied"], ["Imran Shaikh", "Backend at Zeta", "waiting"], ["Kabir Bose", "Sales head, Orbit Foods", "waiting"]] as const;
  const rows = names.map(([n, subject, status], i): ActivityRow => ({
    id: `e-${i}`, channel: "email", at: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(), campaignId: "c-backend", campaignName: "Backend engineer",
    clientName: "Zeta Works", candidateId: `p-e${i}`, candidateName: n, candidateTitle: null, candidateCompany: null, direction: "out",
    by: { id: p.userId, name: p.name, mine: false }, status, subject, preview: null, phone: null, durationSeconds: null,
  }));
  return { rows: p.userId === "u-sana" ? [] : rows, next: null, total: p.userId === "u-sana" ? 0 : rows.length };
}

/** "Emails were busiest in the week of 8 Dec, with 14." The busiest bucket of the busiest series. */
export function weeklyTakeaway(w: PersonWeeklyFull): string | null {
  const word = w.grain === "week" ? "the week of " : "";
  const top = (k: "emails" | "calls") => w.points.reduce((b, p) => (p[k] > b.n ? { n: p[k], start: p.start } : b), { n: 0, start: "" });
  const e = top("emails");
  const c = top("calls");
  const interviews = w.points.reduce((t, p) => t + p.interviews, 0);
  if (e.n === 0 && c.n === 0) return interviews > 0 ? `${count(interviews, "person", "people")} moved to interview.` : null;
  const lead = e.n >= c.n ? `Emails were busiest in ${word}${dayText(e.start)}, with ${fmt(e.n)}` : `Calls were busiest in ${word}${dayText(c.start)}, with ${fmt(c.n)}`;
  return `${lead}${interviews > 0 ? `; ${count(interviews, "person", "people")} moved to interview in all` : ""}.`;
}

/** "The first email gets most of the replies." or "Follow-ups get most of the replies." */
export function touchTakeaway(by: ReadonlyArray<{ touch: string; sent: number; replied: number }>): string | null {
  const all = by.reduce((t, b) => t + b.replied, 0);
  if (all === 0) return "No replies noted yet.";
  const first = by.find((b) => b.touch === "first")?.replied ?? 0;
  return first * 2 >= all ? "The first email gets most of the replies." : "Follow-ups bring in most of the replies.";
}
