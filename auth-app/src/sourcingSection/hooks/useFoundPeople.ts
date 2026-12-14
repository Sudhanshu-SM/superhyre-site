import { useCallback, useEffect, useState } from "react";
import type { MatchList } from "../../api/agent";
import { specApi } from "../../api/agent";
import { api, LIVE } from "../../api/client";
import { onInvalidate } from "../../invalidate";
import type { CandidateSet } from "../../liveCandidate";
import { setFromMatches } from "../../liveCandidate";
import { getSet, putSet, useCandidateSets } from "../../liveCandidates";
import { mergeSet } from "../../liveSourcing";
import { demoSetFor, demoState } from "../demo";

export type LoadState = "loading" | "failed" | "ready";

export type FoundPeople = {
  /** Everyone found for the campaign, with the decisions already made; null until the first read. */
  set: CandidateSet | null;
  state: LoadState;
  /** The most years the role asks for, when it says (a rejection for experience can take the others past it too). */
  yearsMax: number | null;
  /** Reads the list again, quietly: what is on screen stays until the new list arrives. */
  reload: () => void;
};

/**
 * The people a campaign's searches found, read from the server and kept in the shared candidate store (so the chat, the
 * profile and this page show the same person the same way). Read again whenever something is written about people,
 * here or anywhere else (the chat, the agent, a teammate's decision).
 */
export function useFoundPeople(campaignId: string): FoundPeople {
  useCandidateSets();
  const [state, setState] = useState<LoadState>("loading");
  const [yearsMax, setYearsMax] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const reload = useCallback(() => setRound((n) => n + 1), []);

  /* Without a server (the design harness): the demo people, so the page can be seen. */
  useEffect(() => {
    if (LIVE) return;
    const demo = demoState();
    const start = demoSetFor(demo, campaignId);
    if (demo === "failed") setState("failed");
    if (!start) return;
    if (!getSet(campaignId)) putSet(start);
    setState("ready");
  }, [campaignId]);

  useEffect(() => {
    if (!LIVE) return undefined;
    let current = true;
    Promise.all([api<MatchList>("GET", `/v1/campaigns/${campaignId}/matches?includeKnockedOut=true`), specApi.get(campaignId).catch(() => null)])
      .then(([matches, spec]) => {
        if (!current) return;
        const fresh = setFromMatches(campaignId, matches.rows, spec?.approved?.spec ?? null, new Date(), matches.decided ?? [], true);
        putSet(mergeSet(getSet(campaignId), fresh));
        const top = spec?.approved?.spec.yearsMax;
        setYearsMax(top && top > 0 ? top : null);
        setState("ready");
      })
      .catch(() => current && setState((was) => (was === "ready" ? was : "failed")));
    return () => {
      current = false;
    };
  }, [campaignId, round]);

  useEffect(
    () =>
      onInvalidate((effects, campaigns) => {
        const aboutPeople = effects.has("pipeline") || effects.has("candidates") || effects.has("sourcing");
        if (aboutPeople && (campaigns.has(null) || campaigns.has(campaignId))) reload();
      }),
    [campaignId, reload],
  );

  return { set: getSet(campaignId), state, yearsMax, reload };
}
