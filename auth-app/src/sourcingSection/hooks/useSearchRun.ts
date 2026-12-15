import { useCallback, useEffect, useRef, useState } from "react";
import type { SourcingStatus } from "../../api/agent";
import { agentApi, specApi } from "../../api/agent";
import { pressId } from "../../agentCards/specActions";
import { reloadSpec } from "../../specDraft";
import { LIVE } from "../../api/client";
import { getSet, putSet } from "../../liveCandidates";
import { useToast } from "../../toast";
import { demoSearch } from "../demo";
import type { SearchTrouble } from "../../SourceProblemDialog";

export type SearchRun = {
  /** The campaign's sourcing as the server says it stands; null until read. */
  status: SourcingStatus | null;
  /** A search is going now: this page's, the chat's or automated search's. */
  searching: boolean;
  /** People found and not read closely yet are being scored. */
  scoring: boolean;
  /** Why the last Search now didn't start, in words; null when it did. */
  problem: string | null;
  /** How the search this page started ended, in words ("Found 4 new people"); null until one ends. */
  outcome: string | null;
  /** The search this page started could not get people from its source, or stopped: the page shows it in a pop-up. */
  trouble: SearchTrouble | null;
  clearTrouble: () => void;
  /** The last Search now again, the same size. */
  retry: () => void;
  /** Searches with the saved filters; `want` is how many people to look for. Rejects, with why, when it didn't start. */
  searchNow: (want: number) => Promise<void>;
  /** Scores the people found and not read yet. */
  scoreRest: () => void;
};

/** How often the list is read again while people are arriving. */
const WATCH_MS = 2500;
/** After a press, the list is followed this long even if the server has not said the search is running yet. */
const GRACE_MS = 20_000;

/**
 * Searching by hand, and following any search that is running for the campaign. While one runs, the status and the list
 * are read again every few seconds, so people appear in the feed as they are found rather than all at the end.
 * `watchToo`: something else is known to be searching (automated search says so), so the list is followed as well.
 */
export function useSearchRun({ campaignId, onPeopleChanged, watchToo, autoScore = false }: {
  campaignId: string;
  onPeopleChanged: () => void;
  watchToo: boolean;
  /** Scores anyone found but not read yet, without being asked, whenever nothing else runs (a person who may change the campaign). */
  autoScore?: boolean;
}): SearchRun {
  const toast = useToast();
  const [status, setStatus] = useState<SourcingStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [justStarted, setJustStarted] = useState(false);
  const [startedRun, setStartedRun] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const [trouble, setTrouble] = useState<SearchTrouble | null>(null);
  const lastWant = useRef(0);
  /* How many people the campaign had when the search was pressed, to say how many it added. */
  const shownBefore = useRef<number | null>(null);
  const changed = useRef(onPeopleChanged);
  changed.current = onPeopleChanged;

  const readStatus = useCallback(async () => {
    if (!LIVE) return null;
    const next = await agentApi.sourcing(campaignId).catch(() => null);
    if (next) setStatus(next);
    return next;
  }, [campaignId]);

  useEffect(() => {
    setStatus(null);
    void readStatus();
  }, [readStatus]);

  const running = status?.running ?? null;
  /* The search this page started has ended (the server lists it as the last run). */
  const startedEnded = !!startedRun && status?.lastRun?.runId === startedRun;
  /* Said once when the search this page started ends: how many it added, or that it found nobody new. */
  useEffect(() => {
    if (!startedEnded || !status?.lastRun) return;
    const before = shownBefore.current;
    shownBefore.current = null;
    if (before === null) return;
    const added = Math.max(0, status.shown - before);
    const last = status.lastRun;
    /* A source that could not be used, or a search that stopped, is said in a pop-up: not a toast that reads like "nobody fits". */
    if (last.status === "failed" || last.problem) {
      setTrouble(last.status === "failed" ? { why: "failed", error: last.error ?? null } : { why: last.problem!, error: null, found: added });
      setOutcome(added > 0 ? `Found ${added} new ${added === 1 ? "person" : "people"}.` : null);
      return;
    }
    const words = status.lastRun.status === "failed"
      ? "The search stopped before it finished. Try again."
      : added > 0
        ? `Found ${added} new ${added === 1 ? "person" : "people"}.`
        : "Found nobody new. Try wider filters.";
    setOutcome(words);
    toast(words, status.lastRun.status === "failed" ? "error" : "done");
  }, [startedEnded, status, toast]);

  /* Everyone found is scored (no "Score them" button, owner 14 Dec 2026): when a search has ended and some are still unread,
     the rest are read at once. Asked once per state of the list, so a refusal or a person the model cannot read is not
     asked about again and again. */
  const autoAsked = useRef<string | null>(null);
  useEffect(() => {
    if (!LIVE || !autoScore || !status || status.running || !status.approvedSpec) return;
    const left = status.unscored ?? 0;
    if (left === 0) return;
    const key = `${status.shown}:${left}`;
    if (autoAsked.current === key) return;
    autoAsked.current = key;
    void agentApi.score(campaignId).then(() => readStatus(), () => undefined);
  }, [autoScore, campaignId, readStatus, status]);

  const following = starting || (justStarted && !startedEnded) || !!running || watchToo;

  useEffect(() => {
    if (!justStarted) return undefined;
    const t = window.setTimeout(() => setJustStarted(false), GRACE_MS);
    return () => window.clearTimeout(t);
  }, [justStarted]);

  /* Followed while anything runs; once it ends, the list is read one last time so the last people found are there. */
  useEffect(() => {
    if (!following) return undefined;
    const tick = window.setInterval(() => {
      changed.current();
      void readStatus();
    }, WATCH_MS);
    return () => {
      window.clearInterval(tick);
      changed.current();
    };
  }, [following, readStatus]);

  const searchNow = useCallback(
    async (want: number) => {
      setProblem(null);
      setOutcome(null);
      setTrouble(null);
      lastWant.current = want;
      setStarting(true);
      if (!LIVE) {
        await demoSearch(campaignId, want, putSet, getSet).finally(() => setStarting(false));
        return;
      }
      try {
        shownBefore.current = status?.shown ?? null;
        await approveDraftToSearch(campaignId);
        const started = await agentApi.findMore(campaignId, undefined, undefined, want);
        setStatus((was) => (was ? { ...was, running: { runId: started.runId, kind: "search" } } : was));
        setStartedRun(started.runId);
        setJustStarted(true);
        await readStatus();
      } catch (e) {
        const message = e instanceof Error && e.message ? e.message : "Couldn't start the search. Try again.";
        setProblem(message);
        throw new Error(message);
      } finally {
        setStarting(false);
      }
    },
    [campaignId, readStatus, status?.shown],
  );

  const scoreRest = useCallback(() => {
    agentApi
      .score(campaignId)
      .then((r) => {
        toast(r.already ? "Those are already being read." : `Reading ${r.people} ${r.people === 1 ? "person" : "people"}. Their fit appears as each is scored.`);
        void readStatus();
      })
      .catch(() => toast("Couldn't start reading them. Try again.", "error"));
  }, [campaignId, readStatus, toast]);

  return {
    status,
    searching: starting || running?.kind === "search" || (justStarted && !startedEnded),
    scoring: running?.kind === "rescore",
    problem,
    outcome,
    trouble,
    clearTrouble: () => setTrouble(null),
    retry: () => { if (lastWant.current > 0) void searchNow(lastWant.current).catch(() => undefined); },
    searchNow,
    scoreRest,
  };
}

/**
 * Pressing Search is the go-ahead for the requirements, as asking the agent to search is (server: ready-to-search.ts): a new
 * campaign whose drafted requirements nobody approved yet would otherwise only be told to approve them first. The latest draft
 * is approved without a search of its own (this press starts the search), and every screen showing the spec reads it again.
 */
export async function approveDraftToSearch(campaignId: string): Promise<void> {
  const specs = await specApi.get(campaignId).catch(() => null);
  if (!specs || specs.approved || !specs.latest) return;
  await specApi.approve(campaignId, specs.latest.id, { match: false, actionId: pressId() });
  void reloadSpec(campaignId).catch(() => undefined);
}
