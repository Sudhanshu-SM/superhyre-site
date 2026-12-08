import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MatchList } from "./api/agent";
import { agentApi, specApi } from "./api/agent";
import { getCandidate } from "./api/candidates";
import { api, LIVE } from "./api/client";
import { useMayChangeCampaign } from "./campaignRights";
import { onInvalidate } from "./invalidate";
import { candidateFromDetail, candidateFromMatch, setFromMatches } from "./liveCandidate";
import { candidateById, getSet, putSet, setOfCandidate, updateCandidate, useCandidateSets } from "./liveCandidates";
import { mergeSet } from "./liveSourcing";
import { matchFromProfile } from "./liveViews/compareLogic";
import { PageLoader } from "./components/PageLoader";
import { useCampaignFilters } from "./campaignFilters";
import { FiltersPanel } from "./FiltersPanel";
import type { Values } from "./filters";
import { PassReasonDialog } from "./PassReason";
import { ProfileSidebar } from "./ProfileSidebar";
import { SourcedCards } from "./SourcedCards";
import { SourcedAutoLine } from "./AutoSearchPopover";
import { frontierApi } from "./api/frontier";
import { announceSeen, onSeen } from "./autoSearchOpen";
import { markLooked, readLastLooked, whenWords } from "./autoSearchWords";
import { useCampaignRow } from "./campaignStore";
import { useMyId } from "./roleStore";
import { SearchHistoryButton } from "./SearchHistory";
import { SourcedEmpty } from "./SourcedEmpty";
import { SuggestNudge } from "./SuggestNudge";
import { asksAfter } from "./suggestNudge";
import { similarToReject } from "./sourcedSimilar";
import { useToast } from "./toast";
import { hiredKeptNote, takenBackNote, undoNote, withoutDecision } from "./verdictUndo";
import type { Verdict } from "./sourcing";
import "./sourced.css";

/**
 * The visit before this one, read once per campaign per page load and then replaced by now: the page mounts more than once on the way
 * in (the loader, then the list), and a second read would get back the "now" the first one wrote, so nothing would ever be new.
 */
const lastLooks = new Map<string, number | null>();
function lookOnce(userId: string, campaignId: string): number | null {
  const key = `${userId}:${campaignId}`;
  if (!lastLooks.has(key)) {
    lastLooks.set(key, readLastLooked(userId, campaignId));
    markLooked(userId, campaignId);
  }
  return lastLooks.get(key) ?? null;
}

/**
 * Sourced: the people found for one campaign, to review. The ranked list is the page (not a dialog over the chat), the
 * first person is open beside it as soon as it loads, and the arrow keys move down it, opening each in turn. Shortlist
 * with S, reject with X (a rejection takes a short reason). The agent's chat is a click away, but nothing here needs it.
 */
export function SourcedPage({ campaignId, campaignName, onAgent }: {
  campaignId: string;
  campaignName: string;
  onAgent: (prompt?: string, opts?: { send?: boolean }) => void;
}) {
  useCandidateSets();
  const set = LIVE ? getSet(campaignId) : null;
  /* When the person last opened this page (kept in the browser): what automated search found since then shows first. Read once per
     campaign, then this visit becomes the last look. */
  const myId = useMyId();
  useEffect(() => {
    if (myId) lookOnce(myId, campaignId);
  }, [myId, campaignId]);
  const may = useMayChangeCampaign(campaignId);
  const toast = useToast();
  const [state, setState] = useState<"loading" | "failed" | "ready">("loading");
  const [reload, setReload] = useState(0);
  const [verdicts, setVerdicts] = useState<Readonly<Record<string, Verdict>>>({});
  const [profile, setProfile] = useState<{ id: string; ids: readonly string[]; auto?: boolean } | null>(null);
  /* "New": the people this member has not opened (kept on the server). Opening one clears it here at once and on the server; the
     chat's Latest candidates and every other list hear of it too. */
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const markSeen = useCallback((ids: string[] | "all") => {
    setSeen((had) => new Set([...had, ...(ids === "all" ? (set?.candidates.map((c) => c.id) ?? []) : ids)]));
  }, [set]);
  useEffect(() => onSeen((d) => { if (d.campaignId === campaignId) markSeen(d.people); }), [campaignId, markSeen]);
  useEffect(() => {
    if (!LIVE || !profile || profile.auto) return;
    const c = set?.candidates.find((x) => x.id === profile.id);
    if (!c?.newToMe || seen.has(c.id)) return;
    markSeen([c.id]);
    announceSeen(campaignId, [c.id]);
    void frontierApi.viewed(campaignId, [c.id]).catch(() => undefined);
  }, [profile?.id]);
  const row = useCampaignRow(campaignId);
  const next = whenWords(row?.autoSearch?.nextAt ?? null);
  const nothingNew = row?.autoSearch && row.autoSearch.state !== "off"
    ? `Nothing new.${next ? ` Automated search looks again ${/^\d/.test(next) ? `at ${next}` : next}.` : ""}`
    : "Nothing new.";
  const markAllSeen = () => {
    const ids = (set?.candidates ?? []).filter((c) => c.newToMe && !seen.has(c.id)).map((c) => c.id);
    if (!ids.length) return;
    markSeen(ids);
    announceSeen(campaignId, ids);
    void frontierApi.viewed(campaignId, ids).catch(() => undefined);
    toast(`${ids.length} marked as seen.`, "done", {
      label: "Undo",
      onClick: () => {
        setSeen((had) => new Set([...had].filter((x) => !ids.includes(x))));
        // The list is read again so the server's "New" comes back with them.
        void frontierApi.unviewed(campaignId, ids).then(() => setReload((n) => n + 1)).catch(() => undefined);
      },
    });
  };
  const [passing, setPassing] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);
  /* The most years the role asks for, when it says; a rejection for experience past it can take the rest who are past it too. */
  const [yearsMax, setYearsMax] = useState<number | null>(null);
  const [similar, setSimilar] = useState<{ ids: readonly string[]; max: number; reason: string } | null>(null);
  /* How many times someone was rejected with a reason on this page: each is a moment to say a change the daily search suggests. */
  const [asked, setAsked] = useState(0);

  useEffect(() => {
    if (!LIVE) return undefined;
    let live = true;
    Promise.all([api<MatchList>("GET", `/v1/campaigns/${campaignId}/matches`), specApi.get(campaignId).catch(() => null)])
      .then(([m, s]) => {
        if (!live) return;
        putSet(mergeSet(getSet(campaignId), setFromMatches(campaignId, m.rows, s?.approved?.spec ?? null, new Date(), m.decided ?? [])));
        const top = s?.approved?.spec.yearsMax;
        setYearsMax(top && top > 0 ? top : null);
        setState("ready");
      })
      .catch(() => live && setState((cur) => (cur === "ready" ? cur : "failed")));
    return () => { live = false; };
  }, [campaignId, reload]);

  /* Something was written about people (here, in the chat, by the agent): the list is read again. */
  useEffect(() => onInvalidate((effects, campaigns) => {
    if ((effects.has("pipeline") || effects.has("candidates") || effects.has("sourcing")) && (campaigns.has(null) || campaigns.has(campaignId))) setReload((n) => n + 1);
  }), [campaignId]);

  const setVerdict = useCallback((id: string, v: Verdict | null) => {
    setVerdicts((all) => {
      const next = { ...all };
      if (v) next[id] = v;
      else delete next[id];
      return next;
    });
  }, []);
  const firstOf = (id: string) => candidateById(id)?.name.split(" ")[0] ?? "They";
  const onVerdict = useCallback((id: string, v: Verdict | null) => {
    if (v === "shortlisted") {
      setVerdict(id, v);
      agentApi.shortlist(campaignId, [id]).catch(() => setVerdict(id, null));
      return;
    }
    // Reject works on anyone still to review and on someone shortlisted: a shortlisted person moves to Rejected on the board too.
    if (v === "rejected") { setPassing(id); return; }
    const was = ({ ...(getSet(campaignId)?.decisions ?? {}), ...verdicts })[id];
    // A rejection is kept so matching can learn from it: the press says so, and that shortlisting brings them back.
    if (was !== "shortlisted") { toast(undoNote(was).text, "error"); return; }
    // A shortlist taken back: off the board, still in Candidates, and back to review here at once.
    setVerdict(id, null);
    const s = getSet(campaignId);
    if (s) putSet({ ...s, decisions: withoutDecision(s.decisions, id) });
    agentApi.unshortlist(campaignId, [id]).then((r) => {
      const note = takenBackNote(firstOf(id), r);
      if (!note.done) setVerdict(id, "shortlisted");
      toast(note.text, note.done ? "done" : "error", note.done && r.removed > 0 ? { label: "Undo", onClick: () => onVerdictRef.current(id, "shortlisted") } : undefined);
    }).catch(() => {
      setVerdict(id, "shortlisted");
      toast("Couldn't take them off the shortlist. Try again.", "error");
    });
  }, [campaignId, setVerdict, verdicts, toast]);
  const onVerdictRef = useRef(onVerdict);
  onVerdictRef.current = onVerdict;
  const passWith = useCallback((reason: string | undefined) => {
    const id = passing;
    setPassing(null);
    if (!id) return;
    const was = ({ ...(getSet(campaignId)?.decisions ?? {}), ...verdicts })[id];
    setVerdict(id, "rejected");
    agentApi.reject(campaignId, [id], reason).then((r) => {
      // Someone hired is not turned down from here: a hire is changed on the pipeline, where it is asked about first.
      if (r.hiredKept) { setVerdict(id, was ?? null); toast(hiredKeptNote(firstOf(id)), "error"); }
    }).catch(() => setVerdict(id, was ?? null));
    /* Rejected for experience while past the role's range: the others still to review who are past it too are offered. */
    const decided = { ...(getSet(campaignId)?.decisions ?? {}), ...verdicts, [id]: "rejected" as const };
    const ids = similarToReject(getSet(campaignId)?.candidates ?? [], decided, yearsMax, candidateById(id), reason);
    setSimilar(ids.length && yearsMax !== null && reason ? { ids, max: yearsMax, reason } : null);
    if (asksAfter(reason, may)) setAsked((n) => n + 1);
  }, [passing, campaignId, setVerdict, yearsMax, verdicts, may]);
  const rejectSimilar = () => {
    const now = similar;
    setSimilar(null);
    if (!now) return;
    for (const id of now.ids) setVerdict(id, "rejected");
    agentApi.reject(campaignId, [...now.ids], now.reason).then(() => setReload((n) => n + 1)).catch(() => { for (const id of now.ids) setVerdict(id, null); });
  };

  /* The full profile of whoever is open: the list gives the header and the fit, this the history. */
  useEffect(() => {
    if (!LIVE || !profile) return undefined;
    const s = setOfCandidate(profile.id);
    if (!s) return undefined;
    let current = true;
    if (candidateById(profile.id)?.inWorkspace === true || !s.campaignId) {
      getCandidate(profile.id).then((d) => { if (current) updateCandidate(candidateFromDetail(d)); }).catch(() => {});
      return () => { current = false; };
    }
    agentApi.matchProfile(campaignId, profile.id).then((mp) => {
      const base = s.candidates.find((c) => c.id === profile.id);
      if (!current || !base) return;
      updateCandidate(candidateFromMatch(
        { ...matchFromProfile(profile.id, mp), fullName: base.name, headline: base.headline, stage: mp.stage ?? "judged" },
        { criteria: s.criteria, profile: mp, campaignId },
      ));
    }).catch(() => {});
    return () => { current = false; };
  }, [profile?.id, campaignId]);

  const counts = useMemo(() => {
    const all = set?.candidates.length ?? 0;
    const decided = { ...(set?.decisions ?? {}), ...verdicts };
    const shortlisted = Object.values(decided).filter((v) => v === "shortlisted").length;
    const passed = Object.values(decided).filter((v) => v === "rejected").length;
    return { all, shortlisted, toReview: Math.max(0, all - shortlisted - passed) };
  }, [set, verdicts]);
  const unscored = set?.candidates.filter((c) => c.scored === false).length ?? 0;

  /* "Score the rest" starts a run on the server that reads each person in turn, which takes a while: the person is told it
     began, the list is read again every few seconds as people are scored, and the button says so until it is done. */
  const [watchUntil, setWatchUntil] = useState(0);
  const scoreRest = () => {
    setScoring(true);
    agentApi.score(campaignId)
      .then((r) => {
        toast(r.already ? "Those are already being read." : `Reading ${r.people} ${r.people === 1 ? "person" : "people"}. They move into place here as each is scored.`);
        setWatchUntil(Date.now() + 4 * 60_000);
        setReload((n) => n + 1);
      })
      .catch(() => toast("Couldn't start reading them. Try again.", "error"))
      .finally(() => setScoring(false));
  };
  const reading = watchUntil > Date.now() && unscored > 0;
  useEffect(() => {
    if (watchUntil <= Date.now()) return undefined;
    if (unscored === 0) { setWatchUntil(0); toast("Everyone has been read."); return undefined; }
    const t = window.setInterval(() => {
      if (Date.now() > watchUntil) { window.clearInterval(t); setWatchUntil(0); return; }
      setReload((n) => n + 1);
    }, 4000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchUntil, unscored]);

  /* ── THE FILTERS, ON THE LEFT ──
     Laid out like Weekday's search (owner, 6 Dec 2026): the campaign's filters in a rail on the left, the people in the middle, the open
     profile on the right. The rail is the chat's filter panel, filled the same way (campaignFilters.ts). "Search again" saves the
     filters and searches from here: the people found come into this list, and nothing jumps to the chat. */
  const filters = useCampaignFilters(campaignId);
  const foldKey = `sh-fp-sourced:${myId ?? "me"}`;
  const [railFolded, setRailFoldedState] = useState(() => { try { return window.localStorage.getItem(foldKey) === "folded"; } catch { return false; } });
  const setRailFolded = useCallback((f: boolean) => {
    setRailFoldedState(f);
    try { window.localStorage.setItem(foldKey, f ? "folded" : "open"); } catch { /* not worth failing over */ }
  }, [foldKey]);
  const [searching, setSearching] = useState(false);
  const searchHere = useCallback(async (values: Values) => {
    await filters.save(values);
    const before = getSet(campaignId)?.candidates.length ?? 0;
    const { runId } = await agentApi.findMore(campaignId);
    setSearching(true);
    toast("Searching with these filters. New people come into this list.");
    void (async () => {
      const until = Date.now() + 4 * 60_000;
      let status = "running";
      while (Date.now() < until) {
        await new Promise((r) => window.setTimeout(r, 2500));
        try {
          status = (await api<{ run: { status: string } }>("GET", `/v1/runs/${runId}`)).run.status;
        } catch { /* asked again on the next turn */ }
        if (status !== "running" && status !== "queued" && status !== "waiting") break;
      }
      const r = await api<MatchList>("GET", `/v1/campaigns/${campaignId}/matches`).catch(() => null);
      setReload((n) => n + 1);
      setSearching(false);
      const found = r ? Math.max(0, r.rows.length - before) : 0;
      if (status === "failed") toast("The search didn't finish. Try again.", "error");
      else if (status === "done") toast(found > 0 ? `${found} new ${found === 1 ? "person" : "people"} found.` : "Nobody new matched these filters.", found > 0 ? "done" : undefined);
    })();
  }, [filters.save, campaignId, toast]);

  /* The first read of the people found: the SuperHyre loader, in the middle of the page where the fallback's was (a page's file
     arriving and its data arriving are one wait, not two). A list already on hand is shown at once and read again quietly. */
  if (LIVE && state === "loading" && !set) return <PageLoader label="Reading the people found" />;

  return (
    <div className={`spx${LIVE ? "" : " is-plain"}${railFolded ? " is-fp-folded" : ""}`}>
    {LIVE && (
      <FiltersPanel
        campaignId={campaignId}
        campaignName={campaignName}
        base={filters.base}
        applied={filters.applied}
        drafts={filters.drafts}
        meId={myId ?? ""}
        mode={filters.mode}
        mayChange={may}
        loading={filters.loading}
        folded={railFolded}
        onFold={setRailFolded}
        onSearch={searchHere}
      />
    )}
    <div className={`sp cw${profile ? " has-profile" : ""}`}>
      <header className="sp-head">
        <div>
          <h1 className="cw-h1">Sourced</h1>
          <p className="sp-sub t-body-sm">
            {state === "loading" && !set ? "Reading the people found…" : set && counts.all > 0
              ? <>{counts.all} found for {campaignName} · {counts.toReview} to review · {counts.shortlisted} shortlisted</>
              : null}
            {searching && <> · Searching…</>}
          </p>          {LIVE && <SourcedAutoLine campaignId={campaignId} campaignName={campaignName} may={may} onWiden={() => onAgent(`Widen the search for ${campaignName}: it has run out of new people inside the filters.`)} />}
        </div>
        <div className="sp-acts">
          {LIVE && <SearchHistoryButton campaignId={campaignId} />}
          {may && unscored > 0 && <button type="button" className="cw-btn" disabled={scoring || reading} onClick={scoreRest}>{scoring || reading ? `Reading ${unscored}…` : `Score the ${unscored} not read yet`}</button>}
          {may && counts.all > 0 && <button type="button" className="cw-btn is-primary" onClick={() => onAgent(`Find more people for ${campaignName}`, { send: true })}>Find more people</button>}
        </div>
      </header>

      {state === "failed" && !set && (
        <p className="sp-note" role="alert">Couldn't read the people found. <button type="button" className="cn-link" onClick={() => { setState("loading"); setReload((n) => n + 1); }}>Try again</button></p>
      )}
      {set && counts.all === 0 && state === "ready" && (
        <SourcedEmpty campaignId={campaignId} name={campaignName} may={may} onAgent={onAgent} />
      )}
      {similar && may && (
        <p className="sp-similar" role="status">
          <span>{similar.ids.length} more still to review {similar.ids.length === 1 ? "has" : "have"} over {similar.max} years of experience, past what the role asks for.</span>
          <button type="button" className="cw-btn is-primary" onClick={rejectSimilar}>Reject {similar.ids.length === 1 ? "them" : `all ${similar.ids.length}`}</button>
          <button type="button" className="cw-btn" onClick={() => setSimilar(null)}>Not now</button>
        </p>
      )}
      {may && <SuggestNudge campaignId={campaignId} campaignName={campaignName} asked={asked} hidden={similar !== null} onAgent={onAgent} />}
      {set && counts.all > 0 && (
        <SourcedCards
          autoSelect
          seen={seen}
          onMarkAllSeen={markAllSeen}
          nothingNew={nothingNew}
          set={set}
          verdicts={verdicts}
          onVerdict={onVerdict}
          activeId={profile?.id ?? null}
          onOpen={(id, ids, auto) => setProfile({ id, ids, ...(auto ? { auto } : {}) })}
          scoring={scoring || reading}
          {...(may ? { onScoreRest: scoreRest } : {})}
        />
      )}

      <PassReasonDialog who={passing ? (candidateById(passing)?.name.split(" ")[0] ?? "them") : null} onClose={() => setPassing(null)} onPass={passWith} />
      <ProfileSidebar
        candidate={profile ? candidateById(profile.id) ?? null : null}
        onClose={() => setProfile(null)}
        {...(() => {
          if (!profile) return {};
          const i = profile.ids.indexOf(profile.id);
          const go = (d: number) => {
            const next = profile.ids[i + d];
            return next ? () => setProfile({ ids: profile.ids, id: next }) : undefined;
          };
          return { onPrev: go(-1), onNext: go(1), position: { index: i, total: profile.ids.length } };
        })()}
        verdict={profile ? verdicts[profile.id] : undefined}
        onVerdict={onVerdict}
        scrim={false}
        canDecide={may}
        {...(() => {
          const s = profile ? setOfCandidate(profile.id) : null;
          return s ? { criteria: { text: s.criteria.map((c) => c.text), short: s.criteria.map((c) => c.short) } } : {};
        })()}
      />
    </div>
    </div>
  );
}
