import { Check, Sparkle } from "@phosphor-icons/react";
import type { AutoSearchStatus } from "../api/autoSearch";
import { whenWords } from "../autoSearchWords";
import { useCallback, useMemo, useState } from "react";
import { setSources } from "../api/campaigns";
import { openAutoSearch } from "../autoSearchOpen";
import { useCampaignJd } from "../campaignJd";
import { useMayChangeCampaign } from "../campaignRights";
import { refreshCampaign, useCampaignRow } from "../campaignStore";
import type { CampaignRow } from "../campaignsData";
import { panelGroups } from "../filtersPanel";
import { JobDescriptionPopup } from "../JobDescriptionPopup";
import { LIVE } from "../api/client";
import { candidateById } from "../liveCandidates";
import { PassReasonDialog } from "../PassReason";
import { ProfileSidebar } from "../ProfileSidebar";
import { useMyId } from "../roleStore";
import { SearchHistoryButton } from "../SearchHistory";
import { SOURCES, sourceModeOf, type SourceMode } from "../sources";
import type { Candidate, Verdict } from "../sourcing";
import { SuggestNudge } from "../SuggestNudge";
import { useToast } from "../toast";
import { AutoSearchControl } from "./components/controls/AutoSearchControl";
import { JdControl } from "./components/controls/JdControl";
import { CampaignPicker } from "./components/controls/CampaignPicker";
import { SourcePicker } from "./components/controls/SourcePicker";
import { ControlBar } from "./components/ControlBar";
import { SkeletonList } from "./components/CardSkeleton";
import { EmptyState } from "./components/EmptyState";
import { FilterRail } from "./components/FilterRail";
import { PeopleFeed } from "./components/PeopleFeed";
import { SearchAction, SearchNote } from "./components/SearchStrip";
import { ShowBar } from "./components/ShowBar";
import { useArrivals } from "./hooks/useArrivals";
import { useDecisions } from "./hooks/useDecisions";
import { useFeedKeys } from "./hooks/useFeedKeys";
import { useFoundPeople } from "./hooks/useFoundPeople";
import { useOpenPerson } from "./hooks/useOpenPerson";
import { useSearchRun } from "./hooks/useSearchRun";
import { useSeen } from "./hooks/useSeen";
import type { EmptyAction } from "./model/emptyState";
import { emptyKindOf } from "./model/emptyState";
import { DEFAULT_SHOW, fitCounts, fitLabelOf, fitToneOf, groupPeople, isNew, narrowPeople, newCount, newTotal, nextNewId, type ShowState } from "./model/feed";
import { keywordsOf } from "./model/card";
import { DEFAULT_SEARCH_SIZE, foundValue, type SearchSize } from "./model/words";
import { demoFacts, demoState } from "./demo";
import "./sourcingSection.css";

/**
 * The Sourcing page: one campaign's search, and the people it found, in one place.
 *
 *   top     the control bar: the campaign (a picker), the job description, where to search, automated search
 *   left    the search's filters (the same ones the campaign's chat has)
 *   middle  the search row (describe who, how many, Search), then the people found, newest batch first, arriving live
 *   right   the open person's full profile
 *
 * This component only wires the parts together: each part's behaviour is in its own hook (hooks/) and its rules are pure
 * functions with tests (model/).
 */
/** What comes after everyone new is seen: automated search's next look, or a nudge to find more. */
function caughtUpNext(auto: AutoSearchStatus | null): string {
  const live = auto && (auto.state === "on" || auto.state === "searching" || auto.state === "resting");
  if (!live) return "Find more when you're ready.";
  const at = whenWords(auto.nextAt);
  return at ? `Automated search looks again at ${at}. New people will show up here.` : "Automated search keeps looking. New people will show up here.";
}

export function SourcingPage({ campaignId, campaignName, onAgent, campaigns, onPickCampaign }: {
  campaignId: string;
  campaignName: string;
  onAgent: (prompt?: string, opts?: { send?: boolean }) => void;
  /** The campaigns this member may open, for the picker in the title; without them the title is only the name. */
  campaigns?: readonly CampaignRow[];
  onPickCampaign?: (row: CampaignRow) => void;
}) {
  const toast = useToast();
  const may = useMayChangeCampaign(campaignId);
  const meId = useMyId() ?? "";
  const row = useCampaignRow(campaignId);
  const mode = sourceModeOf(row?.setup);
  const autoStatus = row?.autoSearch ?? null;
  const autoSaved = typeof row?.setup === "object" && row.setup !== null && "autoSearch" in row.setup;
  const jd = useCampaignJd(campaignId, row?.setup?.jd ?? "");
  /* Without a server (the design harness) the address picks the state to look at; see demo.ts. */
  const demo = LIVE ? null : demoFacts(demoState());
  const hasJd = demo ? demo.hasJd : !!jd.jd?.text?.trim() || !!row?.setup?.jd?.trim();
  const [jdOpen, setJdOpen] = useState(false);

  /* ── the people found, and what this member has done with them ── */
  const found = useFoundPeople(campaignId);
  const people = found.set?.candidates ?? [];
  const decisions = useDecisions({ campaignId, set: found.set, yearsMax: found.yearsMax, may });
  const seen = useSeen(campaignId, people, found.reload);
  const search = useSearchRun({ campaignId, onPeopleChanged: found.reload, watchToo: autoStatus?.state === "searching" });
  /* A search this member started, or automated search looking on its own. */
  const autoLooking = autoStatus?.state === "searching";
  const searching = search.searching || autoLooking || !!demo?.searching;

  /* ── what the feed shows ── */
  const [show, setShow] = useState<ShowState>(DEFAULT_SHOW);
  const waiting = useMemo(() => people.filter((c) => !decisions.all[c.id]), [people, decisions.all]);
  const shown = useMemo(() => narrowPeople(people, decisions.all, seen.seen, show), [people, decisions.all, seen.seen, show]);
  const groups = useMemo(() => groupPeople(shown, show.sort), [shown, show.sort]);
  const order = useMemo(() => groups.flatMap((g) => g.people.map((c) => c.id)), [groups]);
  const allIds = useMemo(() => people.map((c) => c.id), [people]);
  const arrived = useArrivals(allIds, found.state === "ready");
  const fresh = newCount(waiting, seen.seen);
  const freshTotal = newTotal(waiting);
  const unscored = waiting.filter((c) => c.scored === false).length;
  const person = useOpenPerson(campaignId, order, seen.markOpened);
  /* The words marked on the cards: what the role asks for (its requirements) and its title. */
  const requirementTexts = useMemo(
    () => [...new Set(people.flatMap((c) => (c.result?.requirements ?? []).map((r) => r.text)))].sort().join("\n"),
    [people],
  );
  const keywords = useMemo(() => keywordsOf([campaignName, ...requirementTexts.split("\n")]), [campaignName, requirementTexts]);

  /* ── actions ── */
  const [size, setSize] = useState<SearchSize>(DEFAULT_SEARCH_SIZE);
  const [filtersFocus, setFiltersFocus] = useState<{ group: string; n: number } | null>(null);
  const searchNow = useCallback(() => search.searchNow(size), [search.searchNow, size]);
  const pressSearch = () => void searchNow().catch(() => undefined);
  const searchFor = (n: number) => void search.searchNow(n).catch(() => undefined);

  const changeSource = (next: SourceMode) => {
    setSources(campaignId, next).then(
      () => {
        refreshCampaign(campaignId);
        toast(`Searches now look in ${SOURCES[next].says}.`, "done");
      },
      () => toast("Couldn't change where searches look. Try again.", "error"),
    );
  };

  const onVerdict = (id: string, verdict: Verdict | null) => {
    if (verdict === "shortlisted") decisions.shortlist(id);
    else if (verdict === "rejected") decisions.askReject(id);
    else decisions.takeBack(id);
  };

  const onEmptyAction = (action: EmptyAction) => {
    const run: Record<EmptyAction, () => void> = {
      "add-jd": () => setJdOpen(true),
      search: pressSearch,
      "auto-search": () => openAutoSearch(campaignId, true, document.querySelector(".snc-auto")),
      retry: found.reload,
      "clear-show": () => setShow(DEFAULT_SHOW),
      "edit-filters": () => setFiltersFocus({ group: panelGroups(mode)[0]?.id ?? "", n: Date.now() }),
    };
    run[action]();
  };

  const openId = person.openId;
  const newIds = useMemo(() => new Set(waiting.filter((c) => isNew(c, seen.seen)).map((c) => c.id)), [waiting, seen.seen]);
  const nextNew = nextNewId(order, openId, newIds);
  const goNextNew = nextNew ? () => person.open(nextNew) : undefined;
  useFeedKeys(
    {
      next: person.step(1),
      previous: person.step(-1),
      ...(goNextNew ? { nextNew: goNextNew } : {}),
      ...(may && openId ? { shortlist: () => decisions.shortlist(openId), reject: () => decisions.askReject(openId) } : {}),
    },
    decisions.rejecting === null && !jdOpen,
  );

  const fitOf = useCallback((c: Candidate) => ({ tone: fitToneOf(c), label: fitLabelOf(c) }), []);
  const isNewToMe = useCallback((c: Candidate) => isNew(c, seen.seen), [seen.seen]);

  /* ── what the middle column shows when it has nobody ── */
  const firstRead = found.state === "loading" && !found.set;
  const emptyKind = firstRead
    ? null
    : emptyKindOf({
        failed: found.state === "failed",
        found: people.length,
        waiting: waiting.length,
        shown: shown.length,
        hasJd,
        searching,
        exhausted: !!search.status?.exhausted || !!demo?.exhausted,
      });
  const empty = firstRead ? (
    <SkeletonList count={5} label="Reading the people found" />
  ) : emptyKind ? (
    <EmptyState kind={emptyKind} onAction={onEmptyAction} busy={search.searching} />
  ) : null;
  const incoming = !searching ? null : search.searching || demo ? `Looking for up to ${size} more people…` : "Automated search is looking for more people…";

  const openPerson = openId ? (candidateById(openId) ?? null) : null;
  const criteria = found.set ? { text: found.set.criteria.map((c) => c.text), short: found.set.criteria.map((c) => c.short) } : undefined;

  return (
    <div className="snc">
      <ControlBar
        campaign={
          campaigns && onPickCampaign ? (
            <CampaignPicker current={{ id: campaignId, name: campaignName }} rows={campaigns} onPick={onPickCampaign} />
          ) : (
            <h1 className="snc-title">{campaignName}</h1>
          )
        }
        end={<SearchHistoryButton campaignId={campaignId} iconOnly />}
      >
        <div className="snc-ctl snc-found">
          <span className="snc-found-words">
            <span className="snc-ctl-k">People found</span>
            {firstRead ? (
              <span className="snc-sk is-jd" aria-label="Reading the people found" />
            ) : (
              <span className="snc-found-n">
                {found.state === "failed" && !found.set ? "Couldn't read them" : foundValue(people.length, fresh)}
              </span>
            )}
          </span>
        </div>
        <JdControl jd={jd} onOpen={() => setJdOpen(true)} />
        <SourcePicker mode={mode} disabled={!may} onChange={changeSource} />
        <AutoSearchControl campaignId={campaignId} status={autoStatus} saved={autoSaved} mayChange={may} />
      </ControlBar>

      <div className={`snc-body${openPerson ? " has-profile" : ""}`}>
        <FilterRail campaignId={campaignId} campaignName={campaignName} meId={meId} mayChange={may} onSearch={searchNow} focus={filtersFocus} />

        <PeopleFeed
          toolbar={
            <>
              <ShowBar
                show={show}
                onChange={setShow}
                counts={fitCounts(waiting)}
                newCount={fresh}
                newTotal={freshTotal}
                onMarkAllSeen={seen.markAllSeen}
                hasPeople={people.length > 0}
                action={
                  <SearchAction
                    mode={mode}
                    count={size}
                    onCount={setSize}
                    onSearch={searchFor}
                    searching={search.searching || !!demo?.searching}
                    disabled={!may}
                  />
                }
              />
              <SearchNote searching={search.searching || !!demo?.searching} problem={search.problem} outcome={search.outcome} />
            </>
          }
          notices={
            <>
              {/* Everyone new opened: said once, quietly, with what happens next. Gone on the next visit. */}
              {freshTotal > 0 && fresh === 0 && (
                <p className="snc-caught" role="status">
                  <span className="snc-caught-mark" aria-hidden="true">
                    <Check size={14} weight="bold" />
                  </span>
                  <span>
                    <b>You've seen everyone found so far.</b>
                    <span className="snc-caught-next">{caughtUpNext(autoStatus)}</span>
                  </span>
                </p>
              )}
              {may && unscored > 0 && people.length > 0 && (
                <p className="snc-notice" role="status">
                  <span>{unscored === 1 ? "1 person isn't" : `${unscored} people aren't`} scored yet, so their fit is unknown.</span>
                  <button type="button" className="snc-btn" disabled={search.scoring} onClick={search.scoreRest}>
                    <Sparkle size={14} weight="fill" aria-hidden="true" />
                    {search.scoring ? "Scoring…" : "Score them"}
                  </button>
                </p>
              )}
              {decisions.similar && may && (
                <p className="snc-notice" role="status">
                  <span>
                    {decisions.similar.ids.length} more {decisions.similar.ids.length === 1 ? "has" : "have"} over {decisions.similar.max} years of
                    experience, past what the role asks for.
                  </span>
                  <button type="button" className="snc-btn is-primary" onClick={decisions.rejectSimilar}>
                    Reject {decisions.similar.ids.length === 1 ? "them" : `all ${decisions.similar.ids.length}`}
                  </button>
                  <button type="button" className="snc-btn" onClick={decisions.dismissSimilar}>
                    Not now
                  </button>
                </p>
              )}
              {may && <SuggestNudge campaignId={campaignId} campaignName={campaignName} asked={decisions.asked} hidden={decisions.similar !== null} onAgent={onAgent} />}
            </>
          }
          empty={empty}
          incoming={incoming}
          groups={groups}
          fitOf={fitOf}
          isNew={isNewToMe}
          arrived={arrived}
          openId={openId}
          mayDecide={may}
          keywords={keywords}
          onOpen={person.open}
          onShortlist={decisions.shortlist}
          onReject={decisions.askReject}
        />

        <div className="snc-profile">
          <ProfileSidebar
            docked
            scrim={false}
            candidate={openPerson}
            onClose={person.close}
            {...(person.step(-1) ? { onPrev: person.step(-1) } : {})}
            {...(person.step(1) ? { onNext: person.step(1) } : {})}
            {...(person.position ? { position: person.position } : {})}
            {...(goNextNew ? { nextNew: { left: newIds.size - (openId && newIds.has(openId) ? 1 : 0), go: goNextNew } } : {})}
            verdict={openId ? decisions.all[openId] : undefined}
            onVerdict={onVerdict}
            canDecide={may}
            campaignId={campaignId}
            {...(criteria ? { criteria } : {})}
          />
        </div>
      </div>

      <PassReasonDialog
        who={decisions.rejecting ? (candidateById(decisions.rejecting)?.name.split(" ")[0] ?? "them") : null}
        onClose={decisions.cancelReject}
        onPass={decisions.rejectWith}
      />
      <JobDescriptionPopup open={jdOpen} onClose={() => setJdOpen(false)} campaignId={campaignId} />
    </div>
  );
}
