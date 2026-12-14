import { useCallback, useMemo } from "react";
import { filtersKey, filtersToParams, shortDay } from "../analyticsFilters";
import { getRecruitersFull, type Ladder, type PersonRowFull, type RecruitersFull } from "../api/analytics";
import { Shimmer } from "../components/Shimmer";
import { Block, type ColumnRow } from "./charts";
import { recruitersFixture } from "./fixtures";
import { count, fmt } from "./format";
import { Pick, FilterBar } from "./FilterBar";
import { PageFrame } from "./PageFrame";
import { TeamTable } from "./recruiters/TeamTable";
import { againstWords, inPeriod } from "./scope";
import { useAnalyticsRead } from "./useAnalyticsRead";
import { useAnalyticsUrl } from "./useAnalyticsUrl";
import type { TermId } from "./terms";

/**
 * Recruiters (plan 10): for the person who runs the team. What came of everyone's work, how each person reaches out,
 * who carries how much, what is followed through, and who could use a hand, each one click from that person's page.
 * Not a league table: name order, no ranks, outcomes first, a person compared only with their own period before.
 * Owners and admins only (`analytics.team`); anyone else is sent to My work before this renders (nav.ts).
 */

const TERMS: readonly TermId[] = [
  "activeMember", "touches", "answered", "answerRate", "interviews", "hires", "stepRatio", "shortlisted", "contacted",
  "meetingsBooked", "offers", "replyRate", "connectRate", "conversations", "talkTime", "load", "waiting", "taskOnTime",
  "overdueTask", "followUpGap",
];

export function teamLadder(people: readonly PersonRowFull[]): Ladder {
  const s = (f: (p: PersonRowFull) => number) => people.reduce((t, p) => t + f(p), 0);
  return {
    touches: { n: s((p) => p.emails.sent + p.calls.placed), prev: s((p) => (p.prev?.emailsSent ?? 0) + (p.prev?.callsPlaced ?? 0)) },
    /* The period before has replies, not connected calls: its answered count is the replies only, so the share before is read low; the step ratios use the counts. */
    answered: { n: s((p) => p.emails.replied + p.calls.connected), prev: s((p) => p.prev?.replies ?? 0) },
    interviews: { n: s((p) => p.moves.interviews), prev: s((p) => p.prev?.interviews ?? 0) },
    hires: { n: s((p) => p.moves.hires), prev: s((p) => p.prev?.hires ?? 0) },
  };
}

export function RecruitersAnalyticsPage(): JSX.Element {
  const url = useAnalyticsUrl("analytics-recruiters");
  const { filters } = url;
  const team = url.param("team");
  const key = `recruiters?${filtersKey(filters)}&team=${team}`;
  const load = useCallback(
    (signal: AbortSignal) => getRecruitersFull({ ...filtersToParams(filters), ...(team ? { team } : {}) }, { signal }),
    [filters, team],
  );
  const read = useAnalyticsRead<RecruitersFull>(key, load, () => recruitersFixture(filters, url.standing));
  const d = read.data;
  const people = useMemo(() => {
    const all = d?.people ?? [];
    return team ? all.filter((p) => p.teamIds?.includes(team)) : all;
  }, [d, team]);
  const active = people.filter((p) => p.active !== false && (p.sourced ?? 0) + p.emails.sent + p.calls.placed + p.moves.shortlisted > 0);
  const totals = teamLadder(people);
  const shortlisted = people.reduce((t, p) => t + p.moves.shortlisted, 0);
  const summary = d
    ? `${count(active.length, "person was", "people were")} active ${inPeriod(filters).replace(/^\w/, (ch) => ch.toLowerCase())}. Together: ${count(totals.hires.n, "hire")}, ${fmt(totals.interviews.n)} moved to interview, ${fmt(shortlisted)} shortlisted.`
    : "Everyone's work, side by side.";
  const teams = d?.teams ?? null;
  const personHref = useCallback((p: PersonRowFull) => (p.userId ? url.href("analytics-person", { userId: p.userId }) : null), [url]);

  const bar = (
    <FilterBar
      filters={filters}
      onChange={url.setFilters}
      canPickPerson={url.canPickPerson}
      withView={false}
      member={false}
      against={againstWords(d?.period, filters)}
      extraSet={!!team}
      onClearExtra={() => url.setParam("team", null)}
      extra={teams && teams.length > 0
        ? <Pick label="Team" value={team || null} all="All teams" options={teams.map((t) => ({ id: t.teamId, name: t.name }))} onChange={(v) => url.setParam("team", v)} />
        : null}
    />
  );

  return (
    <PageFrame
      title="Recruiters"
      back={{ href: url.href("analytics-overview"), label: "Analytics" }}
      summary={summary}
      bar={bar}
      /* With one person there is only the invitation: no list of sections that are not on the page. */
      terms={TERMS}
      thresholds={d?.thresholds ?? null}
      readAt={read.at}
      onRefresh={read.retry}
      busy={read.dim}
      jump={url.param("at")}
      onJumped={() => url.setParam("at", null)}
      scrollKey={key}
      ready={!!d}
    >
      {read.failed ? (
        <Block what="the team's figures" title="Recruiters" state={{ failed: true }} onRetry={read.retry} skeleton={null} height={240} />
      ) : !d ? (
        <Block what="the team's figures" title="Recruiters" state={{ loading: true }} skeleton={<RecruitersSkeleton />} height={480} />
      ) : (
        <TeamTable people={people} hrefOf={personHref} />
      )}
    </PageFrame>
  );
}

function RecruitersSkeleton(): JSX.Element {
  return (
    <>
      <Shimmer h={96} r={12} />
      <div style={{ height: 24 }} />
      {/* the people table's shape: a header line, then a row per person */}
      <div className="ax-wait-rows" aria-hidden="true">
        <Shimmer h={12} w="40%" />
        {[0, 1, 2, 3, 4].map((i) => <Shimmer key={i} h={32} />)}
      </div>
    </>
  );
}

/** "12 people moved to interview over these 5 weeks; the busiest week was 8 Dec, with 4." */
export function weeksTakeaway(rows: readonly ColumnRow[]): string | null {
  const first = rows[0];
  if (!first) return null;
  const per = first.cols.map((_, i) => rows.reduce((t, r) => t + (r.cols[i]?.value ?? 0), 0));
  const total = per.reduce((t, n) => t + n, 0);
  if (total === 0) return "Nobody moved to interview in these weeks.";
  const top = per.indexOf(Math.max(...per));
  return `${count(total, "person", "people")} moved to interview over these ${per.length} weeks; the busiest was the week of ${shortDay(first.cols[top]!.start)}, with ${fmt(per[top]!)}.`;
}
