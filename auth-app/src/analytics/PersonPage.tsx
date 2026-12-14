import { CheckSquare, Phone } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo } from "react";
import { filtersKey, filtersToParams } from "../analyticsFilters";
import { getCallsFor, getOutreachFor, getPerson, getPersonWeeklyFull, type CallsFull, type OutreachAnalytics, type OutreachExtras, type PersonAnalytics, type PersonWeeklyFull } from "../api/analytics";
import { useCampaignRows } from "../campaignStore";
import { Shimmer, ShimmerText } from "../components/Shimmer";
import { saveSection } from "../sectionState";
import { initialsOf } from "../ui";
import { Btn } from "./Btn";
import { Block } from "./charts";
import { callsFixture, outreachFixture, personWeeklyFixture } from "./fixtures";
import { personWorldFixture } from "./fixtures/world";
import { hereSince } from "./format";
import { FilterBar } from "./FilterBar";
import { PageFrame } from "./PageFrame";
import { PERSON_TERMS } from "./person/PersonBody";
import { PersonView } from "./person/PersonView";
import { whoLine } from "./person/words";
import { analyticsHref, MY_WORK, MY_WORK_PATH, sharedQuery } from "./routes";
import { againstWords } from "./scope";
import { useAnalyticsRead } from "./useAnalyticsRead";
import { useAnalyticsUrl } from "./useAnalyticsUrl";

/**
 * A recruiter's page, and My work (plan 11). One page, the same blocks, the same numbers: an owner or admin opens
 * anyone's at #/analytics/recruiters/person?userId=…, and everyone has their own at #/analytics/me. The manager's copy
 * has "← Recruiters", the person's name and the line "Meera sees this same page as My work."; the person's own says
 * "My work", goes back to Analytics, and may show the nameless team-typical value. A recruiter who opens someone else's
 * address lands on their own page.
 */

/** Whether this address is a person's own page: #/analytics/me, no person named, or the viewer named. */
export function isMine(path: string, userId: string | null, selfId: string | null): boolean {
  return path === MY_WORK_PATH || !userId || (selfId !== null && userId === selfId);
}

const pathNow = () => (typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, "").replace(/\?.*$/, "").replace(/\/+$/, ""));

export function PersonAnalyticsPage(): JSX.Element {
  const url = useAnalyticsUrl("analytics-person");
  const { filters, selfId, seesTeam, standing } = url;
  const asked = url.param("userId") || null;
  const mine = !seesTeam || isMine(pathNow(), asked, selfId);

  /* A recruiter (or a Personal workspace) has no one else's page: the address becomes their own, quietly. */
  useEffect(() => {
    if (seesTeam || !asked || asked === selfId) return;
    const q = sharedQuery("analytics-person", filters).toString();
    window.history.replaceState(window.history.state, "", `#${MY_WORK_PATH}${q ? `?${q}` : ""}`);
    url.setParam("userId", null);
  }, [seesTeam, asked, selfId]); // eslint-disable-line react-hooks/exhaustive-deps

  const who = mine ? (selfId ?? "me") : asked!;
  const q = filtersToParams({ ...filters, userId: null });
  const key = `${who}?${filtersKey({ ...filters, userId: null })}`;

  const person = useAnalyticsRead<PersonAnalytics>(
    `person/${key}`,
    useCallback((signal) => getPerson(who, q, { signal }), [who, key]), // eslint-disable-line react-hooks/exhaustive-deps
    () => personWorldFixture(mine ? "u-meera" : who, filters, standing, mine),
  );
  const weekly = useAnalyticsRead<PersonWeeklyFull>(
    `person-weekly/${key}`,
    useCallback((signal) => getPersonWeeklyFull(who, q, { signal }), [who, key]), // eslint-disable-line react-hooks/exhaustive-deps
    () => personWeeklyFixture(mine ? "u-meera" : who, filters),
  );
  const calls = useAnalyticsRead<CallsFull>(
    `person-calls/${key}`,
    useCallback((signal) => getCallsFor({ ...q, recruiter: who }, { signal }), [who, key]), // eslint-disable-line react-hooks/exhaustive-deps
    () => callsFixture(mine ? "u-meera" : who, filters),
  );
  const outreach = useAnalyticsRead<OutreachAnalytics & OutreachExtras>(
    `person-outreach/${key}`,
    useCallback((signal) => getOutreachFor({ ...q, recruiter: who }, { signal }), [who, key]), // eslint-disable-line react-hooks/exhaustive-deps
    () => outreachFixture(mine ? "u-meera" : who, filters),
  );

  const campaignRows = useCampaignRows();
  const campaigns = useMemo(() => campaignRows.map((r) => ({ id: r.id, name: r.name })), [campaignRows]);
  const d = person.data;
  const name = d?.person.name ?? "";
  const first = name.split(/\s+/)[0] || "They";
  const former = d?.person.former === true;
  const title = mine ? MY_WORK : name || "A recruiter";
  const under = d
    ? (
      <>
        {former ? "No longer on the team" : whoLine(d, hereSince(d.person.joinedAt))}
        {!mine && !former && standing !== "personal" && <span className="ax-under-same">{first} sees this same page as My work.</span>}
      </>
    )
    : null;

  const openCalls = () => {
    /* The Outreach page opens on the Calls tab with this caller picked, as it would have been left. */
    saveSection("outreach", { tab: "call", q: "", status: "", preset: "any", custom: { from: "", to: "" }, person: mine ? "" : who, offset: 0, size: 25 });
    window.location.hash = "#/outreach";
  };

  const bar = (
    <FilterBar filters={filters} onChange={url.setFilters} canPickPerson={false} withView={false} member={false} against={againstWords(d?.period, filters)} />
  );

  return (
    <PageFrame
      title={title}
      back={mine ? { href: url.href("analytics-overview"), label: "Analytics" } : { href: url.href("analytics-recruiters"), label: "Recruiters" }}
      lead={!mine && name ? <span className="ax-avatar" aria-hidden="true">{initialsOf(name)}</span> : null}
      under={under}
      actions={!former ? (
        <>
          <Btn icon={Phone} onClick={openCalls}>Open calls</Btn>
          <Btn icon={CheckSquare} href="#/">Tasks</Btn>
        </>
      ) : null}
      bar={bar}
      terms={PERSON_TERMS}
      thresholds={d?.thresholds ?? null}
      readAt={person.at}
      onRefresh={() => { person.retry(); weekly.retry(); calls.retry(); outreach.retry(); }}
      busy={person.dim}
      jump={url.param("at")}
      onJumped={() => url.setParam("at", null)}
      scrollKey={`person/${key}`}
      ready={!!d}
      className="is-person"
    >
      {person.failed ? (
        <Block what={mine ? "your work" : `${first}'s work`} title={title} state={{ failed: true }} onRetry={person.retry} skeleton={null} height={240} />
      ) : !d ? (
        <Block what="the page" title={title} state={{ loading: true }} height={520} skeleton={<PersonSkeleton />} />
      ) : (
        <PersonView
          data={d}
          mine={mine}
          who={who}
          filters={filters}
          weekly={weekly}
          calls={calls}
          outreach={outreach}
          campaigns={campaigns}
          hrefCampaign={(id) => analyticsHref("analytics-campaign", { ...filters, userId: null }, { extra: { id } })}
        />
      )}
    </PageFrame>
  );
}

function PersonSkeleton(): JSX.Element {
  return (
    <>
      <ShimmerText lines={1} w="60%" />
      <div className="axc-figs is-big" style={{ "--axc-n": 4, marginTop: 24 } as React.CSSProperties}>
        {[0, 1, 2, 3].map((i) => <div key={i} className="axc-fig"><ShimmerText lines={1} w="50%" /><Shimmer h={40} w="40%" /></div>)}
      </div>
      <div style={{ height: 32 }} />
      <Shimmer h={96} r={12} />
      <div style={{ height: 32 }} />
      <Shimmer h={160} r={12} />
    </>
  );
}

