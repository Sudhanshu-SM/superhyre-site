import { Check } from "@phosphor-icons/react";
import type { AutoSearchStatus } from "../api/autoSearch";
import { whenWords } from "../autoSearchWords";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { autoProblemSeen, markAutoProblemSeen, SourceProblemDialog } from "../SourceProblemDialog";
import { ControlBar } from "./components/ControlBar";
import { SkeletonList } from "./components/CardSkeleton";
import { EmptyState } from "./components/EmptyState";
import { FilterRail } from "./components/FilterRail";
import { useCampaignFilters } from "../campaignFilters";
import { filterTermsOf } from "../filterMarks";
import { PeopleFeed } from "./components/PeopleFeed";
import { SearchAction, SearchNote } from "./components/SearchStrip";
import { ShowBar } from "./components/ShowBar";
import { viewFileName, viewTable } from "./model/export";
import { download, toCSV, toXLSX } from "../exportTable";
import { recordExport } from "../api/exports";
import { useArrivals } from "./hooks/useArrivals";
import { useDecisions } from "./hooks/useDecisions";
import { useFeedKeys } from "./hooks/useFeedKeys";
import { useFoundPeople } from "./hooks/useFoundPeople";
import { useOpenPerson } from "./hooks/useOpenPerson";
import { useSearchRun } from "./hooks/useSearchRun";
import { useSeen } from "./hooks/useSeen";
import type { EmptyAction } from "./model/emptyState";
import { emptyKindOf } from "./model/emptyState";
import { DEFAULT_SHOW, fitCounts, fitLabelOf, fitToneOf, groupPeople, isNew, narrowPeople, newCount, newTotal, nextNewId, shortlistedOf, type ShowState } from "./model/feed";
import { keywordsOf } from "./model/card";
import { DEFAULT_SEARCH_SIZE, type SearchSize } from "./model/words";
import { FoundControl } from "./components/controls/FoundControl";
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

export function SourcingPage({ campaignId, campaignName, onAgent, campaigns, onPickCampaign, onNewCampaign }: {
  campaignId: string;
  campaignName: string;
  onAgent: (prompt?: string, opts?: { send?: boolean }) => void;
  /** The campaigns this member may open, for the picker in the title; without them the title is only the name. */
  campaigns?: readonly CampaignRow[];
  onPickCampaign?: (row: CampaignRow) => void;
  /** Starts a new campaign from the switcher; the page opens on it once made. Absent when the person can't create one. */
  onNewCampaign?: (() => void) | undefined;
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
  const search = useSearchRun({ campaignId, onPeopleChanged: found.reload, watchToo: autoStatus?.state === "searching", autoScore: may });
  /* A search this member started, or automated search looking on its own. */
  const autoLooking = autoStatus?.state === "searching";
  /* While automated search is on, its state is read again: the batch ending turns "Searching now" into "Next around 3 pm"
     and takes the loader row away without a reload. */
  const autoOn = autoStatus !== null && autoStatus.state !== "off" && autoStatus.state !== "paused";
  useEffect(() => {
    if (!autoOn) return undefined;
    /* Quickly while a batch runs; now and then between batches, so a batch that starts and ends between reads (or a
       "Search now") still moves the next time on. */
    const t = window.setInterval(() => { if (!document.hidden) refreshCampaign(campaignId); }, autoLooking ? 5_000 : 15_000);
    return () => window.clearInterval(t);
  }, [autoOn, autoLooking, campaignId]);
  const searching = search.searching || autoLooking || !!demo?.searching;

  /* Automated search could not get people from its source: said once in a pop-up for each time it began, then not again. */
  const autoProblem = autoStatus?.problem ?? null;
  const [autoProblemOpen, setAutoProblemOpen] = useState(false);
  useEffect(() => {
    setAutoProblemOpen(!!autoProblem && !autoProblemSeen(campaignId, autoProblem.at));
  }, [autoProblem?.at, autoProblem, campaignId]);
  const closeAutoProblem = () => {
    if (autoProblem) markAutoProblemSeen(campaignId, autoProblem.at);
    setAutoProblemOpen(false);
  };

  /* ── what the feed shows ── */
  const [show, setShow] = useState<ShowState>(DEFAULT_SHOW);
  const waiting = useMemo(() => people.filter((c) => !decisions.all[c.id]), [people, decisions.all]);
  const shortlistedN = useMemo(() => shortlistedOf(people, decisions.all).length, [people, decisions.all]);
  const shown = useMemo(() => narrowPeople(people, decisions.all, seen.seen, show), [people, decisions.all, seen.seen, show]);
  const groups = useMemo(() => groupPeople(shown, show.sort), [shown, show.sort]);
  const order = useMemo(() => groups.flatMap((g) => g.people.map((c) => c.id)), [groups]);
  const allIds = useMemo(() => people.map((c) => c.id), [people]);
  const arrived = useArrivals(allIds, found.state === "ready");
  const fresh = newCount(waiting, seen.seen);
  const freshTotal = newTotal(waiting);
  const person = useOpenPerson(campaignId, order, seen.markOpened);
  /* The words marked on the cards: what the role asks for (its requirements) and its title. */
  const requirementTexts = useMemo(
    () => [...new Set(people.flatMap((c) => (c.result?.requirements ?? []).map((r) => r.text)))].sort().join("\n"),
    [people],
  );
  const keywords = useMemo(() => keywordsOf([campaignName, ...requirementTexts.split("\n")]), [campaignName, requirementTexts]);
  /* The filters applied to the campaign's searches (the panel on the left shows the same ones): a value a profile shows
     whole, such as CFA, is marked on its card and in its profile. Kept by its words so the cards' memo holds. */
  const campaignFilters = useCampaignFilters(campaignId);
  const termsKey = filterTermsOf(campaignFilters.applied).join("\u0000");
  const filterTerms = useMemo(() => (termsKey ? termsKey.split("\u0000") : []), [termsKey]);

  /* ── actions ── */
  /** The list on screen, in its order, to a file. */
  const exportView = (format: "csv" | "xlsx") => {
    const list = groups.flatMap((g) => g.people);
    const table = viewTable(list, decisions.all);
    const name = viewFileName(campaignName, show, format);
    if (format === "csv") download(toCSV(table), "text/csv;charset=utf-8", name);
    else download(toXLSX(table), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name);
    if (LIVE) void recordExport({ kind: "candidates", campaignId, format, rowCount: list.length, filters: { ...show } }).catch(() => {});
    toast(`Exported ${list.length} ${list.length === 1 ? "person" : "people"}.`, "done");
  };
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
    decisions.rejecting === null && !jdOpen && !search.trouble && !autoProblemOpen,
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
        list: show.list,
        shortlisted: shortlistedN,
      });
  const empty = firstRead ? (
    <SkeletonList count={5} label="Reading the people found" />
  ) : emptyKind ? (
    <EmptyState kind={emptyKind} onAction={onEmptyAction} busy={search.searching} />
  ) : null;
  const incoming = !searching ? null : search.searching || demo ? `Looking for up to ${size} more people…` : "Automated search is looking for more people…";

  /* The click answers at once (the card lights up on this frame); the profile, the heaviest thing on the page, follows in a
     background render React can drop if the next click or arrow press comes first, so moving down the list never waits on
     the panel (13 Dec 2026: clicks spent ~50 ms building the panel before anything painted). */
  /* On the page's first frame the column holds a shimmer and the profile is drawn on the frame after, so arriving costs
     one light frame instead of one heavy one; the profile then fades in over the shimmer. */
  const [pageDrawn, setPageDrawn] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPageDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const deferredId = useDeferredValue(openId);
  const panelId = pageDrawn ? deferredId : null;
  const openPerson = panelId ? (candidateById(panelId) ?? null) : null;

  /* While the profile's column opens or folds, the list narrows or widens every frame: for that third of a second only
     the rows in view are laid out (the rest wait, sized as last seen), so the motion stays smooth. Set on the element
     directly, not through state, so the page does not render again for it. */
  const bodyRef = useRef<HTMLDivElement>(null);
  /* While the list is first read, the column is held open with a shimmer in it, so the page never changes width as it loads. */
  const hasProfile = Boolean(openId) || firstRead;
  /* The first person opens by themselves as the page arrives (useOpenPerson): that is the page taking its shape, not the
     recruiter opening someone, so the column is simply there, list and profile fading in together, with no slide and no
     cards narrowing under it (owner, 14 Dec 2026). Opening and closing by hand after that slides. */
  const firstOpen = useRef(true);
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!el) return undefined;
    if (hasProfile && firstOpen.current) {
      firstOpen.current = false;
      el.classList.add("is-settling");
      const t = window.setTimeout(() => el.classList.remove("is-settling"), 120);
      return () => window.clearTimeout(t);
    }
    el.classList.add("is-resizing");
    const t = window.setTimeout(() => el.classList.remove("is-resizing"), 480);
    return () => window.clearTimeout(t);
  }, [hasProfile]);
  /* The page comes in the way Home does (owner, 14 Dec 2026: "look how smoothly things appear in Home"): each part rises
     6px and fades in, a beat after the one before. The class is on the page only while it arrives, so people found
     later, opening someone or deciding never replay it. */
  const pageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = pageRef.current;
    if (!el) return undefined;
    el.classList.add("is-entering");
    const t = window.setTimeout(() => el.classList.remove("is-entering"), 1100);
    return () => window.clearTimeout(t);
  }, []);
  const criteria = found.set ? { text: found.set.criteria.map((c) => c.text), short: found.set.criteria.map((c) => c.short) } : undefined;

  return (
    <div className="snc" ref={pageRef}>
      <ControlBar
        campaign={
          campaigns && onPickCampaign ? (
            <CampaignPicker current={{ id: campaignId, name: campaignName }} rows={campaigns} onPick={onPickCampaign} onNew={onNewCampaign} />
          ) : (
            <h1 className="snc-title">{campaignName}</h1>
          )
        }
        end={<SearchHistoryButton campaignId={campaignId} iconOnly />}
      >
        <FoundControl people={people} reading={firstRead} failed={found.state === "failed" && !found.set} />
        <JdControl jd={jd} onOpen={() => setJdOpen(true)} />
        <SourcePicker mode={mode} disabled={!may} onChange={changeSource} />
        <AutoSearchControl campaignId={campaignId} status={autoStatus} saved={autoSaved} mayChange={may} />
      </ControlBar>

      <div className={`snc-body${hasProfile ? " has-profile" : ""}`} ref={bodyRef}>
        <FilterRail filters={campaignFilters} campaignId={campaignId} campaignName={campaignName} meId={meId} mayChange={may} onSearch={searchNow} focus={filtersFocus} />

        <PeopleFeed
          toolbar={
            <>
              <ShowBar
                show={show}
                onChange={setShow}
                counts={fitCounts(waiting)}
                shortlisted={shortlistedN}
                newCount={fresh}
                newTotal={freshTotal}
                onMarkAllSeen={seen.markAllSeen}
                hasPeople={people.length > 0}
                exportCount={order.length}
                onExport={exportView}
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
          notices={show.list === "shortlisted" ? null : (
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
          )}
          empty={empty}
          incoming={incoming}
          groups={groups}
          fitOf={fitOf}
          isNew={isNewToMe}
          arrived={arrived}
          openId={openId}
          mayDecide={may}
          keywords={keywords}
          filterTerms={filterTerms}
          onOpen={person.open}
          onShortlist={decisions.shortlist}
          onReject={decisions.askReject}
          shortlistedList={show.list === "shortlisted"}
          onTakeBack={decisions.takeBack}
        />

        <div className="snc-profile">
          {hasProfile && !openPerson && <ProfileSkeleton />}
          <ProfileSidebar
            docked
            scrim={false}
            candidate={openPerson}
            onClose={person.close}
            {...(person.step(-1) ? { onPrev: person.step(-1) } : {})}
            {...(person.step(1) ? { onNext: person.step(1) } : {})}
            {...(person.position ? { position: person.position } : {})}
            {...(goNextNew ? { nextNew: { left: newIds.size - (openId && newIds.has(openId) ? 1 : 0), go: goNextNew } } : {})}
            verdict={panelId ? decisions.all[panelId] : undefined}
            onVerdict={onVerdict}
            canDecide={may}
            campaignId={campaignId}
            filterTerms={filterTerms}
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
      <SourceProblemDialog trouble={search.trouble} from="search" onClose={search.clearTrouble} onRetry={search.retry} />
      <SourceProblemDialog
        trouble={!search.trouble && autoProblemOpen && autoProblem ? { why: autoProblem.why } : null}
        from="auto"
        onClose={closeAutoProblem}
      />
    </div>
  );
}

/** The profile's place while the page is first read: the shape of the profile header, its actions and tabs, shimmering. */
function ProfileSkeleton() {
  return (
    <div className="snc-psk" aria-hidden="true">
      <div className="snc-psk-who">
        <span className="snc-sk snc-psk-face" />
        <span className="snc-psk-id">
          <span className="snc-sk is-name" />
          <span className="snc-sk is-read" />
        </span>
      </div>
      <div className="snc-psk-acts">
        <span className="snc-sk is-btn" />
        <span className="snc-sk is-btn" />
      </div>
      <span className="snc-sk snc-psk-tabs" />
      {[92, 84, 70, 88, 60].map((w, i) => (
        <span key={i} className="snc-sk is-read" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}
