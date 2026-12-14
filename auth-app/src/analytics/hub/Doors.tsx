import { ArrowRight } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { isFailed, type Part, type SummaryAnalytics } from "../../api/analytics";
import { biggestDrop, funnelRows, toRatio } from "../../analyticsView";
import { Shimmer, ShimmerText } from "../../components/Shimmer";
import { Btn } from "../Btn";
import { ColumnRows, HBars, StepLine, Takeaway, type HBar } from "../charts";
import { Block, type Ghost } from "../charts/Block";
import { changeWords, count, daysText, firstName, fmt, hoursText, joinWords, pointsChange, rateText, rose } from "../format";
import { ladderLabel, ladderSteps, ladderTakeaway } from "../ladder";

/**
 * The hub's four sections (plan 6.2, 6.3): the doors to the detail pages. Not four cards: each has its own layout and
 * lead form, the lead form of its page in small, and the four sit on one hairline cross. A section is a whole-area link
 * (its heading's link is stretched over it) with one explicit button to the same place.
 */

type Data = SummaryAnalytics;
type Ready<K extends keyof Data> = Exclude<NonNullable<Data[K]>, { failed: true }>;

export type DoorState = { loading: boolean; dim: boolean; onRetry: () => void; quiet: Ghost | null };

function Door({ id, title, href, button, area, children }: {
  id: string; title: string; href: string; button: string; area: "wide" | "narrow"; children: ReactNode;
}): JSX.Element {
  return (
    <section className={`ax-door is-${area}`} aria-labelledby={`ax-door-${id}`}>
      <h2 className="ax-door-h" id={`ax-door-${id}`}>
        <a className="ax-door-link" href={href}>{title}<ArrowRight size={16} aria-hidden="true" /></a>
      </h2>
      <div className="ax-door-b">{children}</div>
      <div className="ax-door-f"><Btn icon={ArrowRight} trail href={href}>{button}</Btn></div>
    </section>
  );
}

/** One section's body in its state: shimmer, failed, or what it says. */
function Body<T>({ part, what, title, s, skeleton, height, children }: {
  part: Part<T> | null | undefined; what: string; title: string; s: DoorState; skeleton: ReactNode; height: number;
  children: (v: T) => ReactNode;
}): JSX.Element {
  if (s.loading || !part) return <Block what={what} title={title} state={{ loading: true }} skeleton={skeleton} height={height} />;
  if (isFailed(part)) return <Block what={what} title={title} state={{ failed: true }} onRetry={s.onRetry} skeleton={skeleton} height={height} />;
  return <Block what={what} title={title} state={{ dim: s.dim }} skeleton={skeleton} height={height}>{children(part)}</Block>;
}

const Lines = ({ n = 4 }: { n?: number }) => <ShimmerText lines={n} />;

/* ── Campaigns: four figures in a row above the bars ── */

export function CampaignsDoor({ part, href, s }: { part: Part<Ready<"campaigns">> | undefined; href: string; s: DoorState }): JSX.Element {
  return (
    <Door id="campaigns" title="Campaigns" href={href} button="Open campaigns analytics" area="wide">
      <Body part={part} what="campaigns" title="Where people drop" s={s} height={300} skeleton={<><Shimmer h={44} /><Lines n={6} /></>}>
        {(c) => {
          const rows = funnelRows(c.funnel);
          const empty = rows.every((r) => r.n === 0);
          const bars: HBar[] = rows.map((r, i) => ({
            id: r.id, label: r.label, value: r.n, count: fmt(r.n),
            share: i === 0 || !r.fromPrev ? null : rateText(r.fromPrev).split(" · ")[0]!, accent: r.id === "hired",
          }));
          return (
            <>
              <dl className="ax-door-figs">
                <div><dt>{fmt(c.active)} active</dt><dd>{c.opened > 0 ? `${fmt(c.opened)} opened` : "none opened"}</dd></div>
                <div><dt>{fmt(c.quiet)} quiet</dt><dd>over a week</dd></div>
                <div><dt>{fmt(c.waiting)} waiting</dt><dd>past a week</dd></div>
                {c.daysToFirstHire?.days === null || c.daysToFirstHire?.days === undefined
                  ? <div><dt>No hire yet</dt><dd>days to a first hire show after one</dd></div>
                  : <div><dt>{daysText(c.daysToFirstHire)}</dt><dd>to a first hire</dd></div>}
              </dl>
              <h3 className="ax-door-sub">Where people drop</h3>
              {!empty && <Takeaway>{biggestDrop(rows)}</Takeaway>}
              {empty && s.quiet
                ? <Block what="campaigns" title="Where people drop" state={{ empty: s.quiet }} skeleton={null} height={180} />
                : <HBars rows={bars} label="People at each step, from found to hired" tone="blue" />}
            </>
          );
        }}
      </Body>
    </Door>
  );
}

/* ── Sourcing: one figure as a sentence, the split bar, three label-and-value lines ── */

export function SourcingDoor({ part, href, s }: { part: Part<Ready<"sourcing">> | undefined; href: string; s: DoorState }): JSX.Element {
  return (
    <Door id="sourcing" title="Sourcing" href={href} button="Open sourcing analytics" area="narrow">
      <Body part={part} what="sourcing" title="Found by source" s={s} height={300} skeleton={<><ShimmerText lines={1} /><Shimmer h={6} /><Lines n={3} /></>}>
        {(v) => {
          const total = v.bySource.reduce((t, p) => t + p.found, 0);
          return (
            <>
              <p className="ax-door-lead">
                <b>{count(v.found.n, "person", "people")} found</b>
                {v.found.n !== v.found.prev && <span className={rose(v.found.n, v.found.prev) ? "is-rise" : undefined}>, {changeWords(v.found.n, v.found.prev)}</span>}
              </p>
              {total > 0
                ? (
                  <>
                    <Takeaway>{sourceTakeaway(v.bySource, v.found.n || total)}</Takeaway>
                    <HBars
                      tone="blue"
                      label="People found, by source"
                      rows={v.bySource.map((p) => ({ id: p.source, label: p.label, value: p.found, count: fmt(p.found) }))}
                    />
                  </>
                )
                : s.quiet && <Block what="sourcing" title="Found by source" state={{ empty: s.quiet }} skeleton={null} height={120} />}
              <dl className="ax-door-lines">
                <div><dt>Shortlisted</dt><dd>{v.shortlisted.of > 0 ? `${rateText(v.shortlisted)} decided` : "None decided yet"}</dd></div>
                <div><dt>Automated</dt><dd>{v.automated.found > 0 ? `${fmt(v.automated.found)} of the ${fmt(v.found.n)}` : "None this period"}</dd></div>
                {v.bought !== null && <div><dt>Bought</dt><dd>{count(v.bought, "profile")}</dd></div>}
              </dl>
            </>
          );
        }}
      </Body>
    </Door>
  );
}

/* ── Outreach: two lines, a small column row per channel, two lines ── */

export function OutreachDoor({ part, href, s }: { part: Part<Ready<"outreach">> | undefined; href: string; s: DoorState }): JSX.Element {
  return (
    <Door id="outreach" title="Outreach" href={href} button="Open outreach analytics" area="narrow">
      <Body part={part} what="outreach" title="By channel" s={s} height={300} skeleton={<><Lines n={2} /><Shimmer h={32} /><Shimmer h={32} /><Lines n={2} /></>}>
        {(o) => {
          const before = { n: o.all.previous.answered, of: o.all.previous.sent, rate: o.all.previous.sent ? (o.all.previous.answered / o.all.previous.sent) * 100 : null, smallN: o.all.previous.sent < 5 };
          const pts = pointsChange(o.all.answer, before);
          const wa = o.channels.whatsapp;
          const rows = [
            { id: "email", label: "Email", hue: "blue" as const, noun: "emails sent", partNoun: "answered", figures: o.channels.email, pick: (w: (typeof o.weekly)[number]) => w.email },
            { id: "calls", label: "Calls", hue: "amber" as const, noun: "calls placed", partNoun: "picked up", figures: o.channels.calls, pick: (w: (typeof o.weekly)[number]) => w.calls },
            ...(wa.connected ? [{ id: "whatsapp", label: "WhatsApp", hue: "violet" as const, noun: "messages sent", partNoun: "answered", figures: wa, pick: (w: (typeof o.weekly)[number]) => w.whatsapp ?? { sent: 0, answered: 0 } }] : []),
          ];
          return (
            <>
              <p className="ax-door-lead"><b>{fmt(o.all.sent)} sent or placed</b></p>
              <p className="ax-door-line">{o.all.sent > 0 ? `${rateText(o.all.answer)} answered${pts ? `, ${pts}` : ""}` : "Nothing sent in this period"}</p>
              {o.weekly.length > 0
                ? (
                  <>
                  <Takeaway>{channelTakeaway(rows.map((r) => ({ label: r.label, answer: r.figures.answer })))}</Takeaway>
                  <ColumnRows
                    still
                    axis={false}
                    height={32}
                    label="Touches per week, by channel"
                    rows={rows.map((r) => ({
                      id: r.id, label: r.label, hue: r.hue, noun: r.noun, partNoun: r.partNoun,
                      total: r.figures.sent > 0 ? rateText(r.figures.answer) : "–",
                      cols: o.weekly.map((w) => ({ start: w.start, value: r.pick(w).sent, part: r.pick(w).answered })),
                    }))}
                  />
                  </>
                )
                : s.quiet && <Block what="outreach" title="By channel" state={{ empty: s.quiet }} skeleton={null} height={96} />}
              {!wa.connected && <p className="ax-door-line is-muted">WhatsApp not connected yet</p>}
              <p className="ax-door-line">First reply usually {hoursText(o.timeToFirstReply) === "Not enough yet" ? "not known yet" : hoursText(o.timeToFirstReply)}</p>
              {o.waiting > 0 && <p className="ax-door-line is-muted">{count(o.waiting, "email")} still waiting</p>}
            </>
          );
        }}
      </Body>
    </Door>
  );
}

/* ── Recruiters: one figure, the step line, two sentences ── */

export function TeamDoor({ part, href, s }: { part: Part<Ready<"team">> | undefined; href: string; s: DoorState }): JSX.Element {
  return (
    <Door id="team" title="Recruiters" href={href} button="Open recruiters" area="wide">
      <Body part={part} what="the team" title="From effort to outcome" s={s} height={300} skeleton={<><ShimmerText lines={1} /><Shimmer h={72} /><Lines n={2} /></>}>
        {(t) => (
          <>
            <p className="ax-door-lead"><b>{count(t.active, "person", "people")} active</b></p>
            <Takeaway>{ladderTakeaway(t.ladder)}</Takeaway>
            <StepLine steps={ladderSteps(t.ladder)} label={ladderLabel(t.ladder)} size="md" />
            <p className="ax-door-line">
              {t.load > 0 ? `Looking after ${count(t.load, "person", "people")} between them${t.waiting > 0 ? `; ${fmt(t.waiting)} ${t.waiting === 1 ? "has" : "have"} waited more than a week.` : "."}` : "Nobody in progress right now."}
            </p>
            {t.wins.length > 0 && (
              <p className="ax-door-line">
                {joinWords(t.wins.map((w) => firstName(w.name)))} {t.wins.length === 1 ? "moved someone to interview." : "each moved someone to interview."}
              </p>
            )}
          </>
        )}
      </Body>
    </Door>
  );
}

/* ── My work, for a recruiter and a Personal workspace ── */

export function MyWorkDoor({ part, href, s }: { part: Part<Ready<"me">> | undefined; href: string; s: DoorState }): JSX.Element {
  return (
    <Door id="me" title="My work" href={href} button="Open my work" area="wide">
      <Body part={part} what="your work" title="My work" s={s} height={300} skeleton={<><ShimmerText lines={1} /><Shimmer h={72} /><Lines n={2} /></>}>
        {(m) => {
          const did = [
            m.hires.n > 0 ? `hired ${count(m.hires.n, "person", "people")}` : null,
            m.interviews.n > 0 ? `moved ${fmt(m.interviews.n)} to interview` : null,
            m.shortlisted.n > 0 ? `shortlisted ${fmt(m.shortlisted.n)}` : null,
          ].filter((x): x is string => !!x);
          const waits = m.waitingLongest.slice(0, 3);
          return (
            <>
              <p className="ax-door-lead">{did.length > 0 ? `You ${joinWords(did)}.` : "A quiet stretch so far."}</p>
              <Takeaway>{ladderTakeaway(m.ladder)}</Takeaway>
              <StepLine steps={ladderSteps(m.ladder)} label={ladderLabel(m.ladder)} size="md" />
              {waits.length > 0 && (
                <p className="ax-door-line">
                  {count(m.waitingLongest.length, "person has", "people have")} waited on you more than a week:{" "}
                  {waits.map((w, i) => `${w.name} (${i === 0 ? `${w.days} days` : w.days})`).join(", ")}.
                </p>
              )}
            </>
          );
        }}
      </Body>
    </Door>
  );
}

/** "Most came from our DB: 96 of 212." */
export function sourceTakeaway(by: ReadonlyArray<{ label: string; found: number }>, total: number): string | null {
  const top = [...by].filter((b) => b.label !== "Other").sort((a, b) => b.found - a.found)[0];
  if (!top || total === 0) return null;
  return `Most came from ${top.label}: ${fmt(top.found)} of ${fmt(total)}.`;
}

/** "Calls are answered most: 58% · 21 of 36." Only channels with enough behind them are compared. */
export function channelTakeaway(rows: ReadonlyArray<{ label: string; answer: { n: number; of: number; rate: number | null; smallN: boolean } }>): string | null {
  const ok = rows.filter((r) => r.answer.of >= 5 && r.answer.rate !== null);
  if (ok.length === 0) return null;
  const best = [...ok].sort((a, b) => (b.answer.rate ?? 0) - (a.answer.rate ?? 0))[0]!;
  if (ok.length === 1) return `${best.label} answered: ${rateText(toRatio(best.answer.n, best.answer.of))}.`;
  return `${best.label === "Email" ? "Emails are" : `${best.label} are`} answered most: ${rateText(toRatio(best.answer.n, best.answer.of))}.`;
}
