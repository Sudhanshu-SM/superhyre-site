import { useCallback, useEffect, useState } from "react";
import { agentApi } from "../../api/agent";
import { getCandidate } from "../../api/candidates";
import { LIVE } from "../../api/client";
import { candidateFromDetail, candidateFromMatch } from "../../liveCandidate";
import { candidateById, setOfCandidate, updateCandidate } from "../../liveCandidates";
import { matchFromProfile } from "../../liveViews/compareLogic";

export type OpenPerson = {
  /** Whose profile is open on the right; null when none is. */
  openId: string | null;
  open: (id: string) => void;
  close: () => void;
  /** The next or the previous person in the feed's order, when there is one. */
  step: (by: 1 | -1) => (() => void) | undefined;
  position: { index: number; total: number } | null;
};

/**
 * The person open on the right. The feed's first person opens as soon as the list is there (as on Weekday: the profile is
 * always beside the list), and when the open person is decided the next one opens. Their full profile (work history,
 * education) is read when they open; the card already has the rest.
 */
export function useOpenPerson(campaignId: string, order: readonly string[], onOpened: (id: string) => void): OpenPerson {
  const [chosen, setOpenId] = useState<string | null>(null);
  const [closedByHand, setClosedByHand] = useState(false);

  /* Whoever was open has left the feed (decided, or hidden by Show): the one that took their place opens. Worked out
     during the render rather than set by an effect afterwards, so the first person is open on the page's very first
     frame: the page arrives with its profile column already in place instead of the list drawing full width and
     then narrowing a frame later (owner, 14 Dec 2026: "when the sourcing page opens it's snappy"). */
  const openId = closedByHand ? null : chosen && order.includes(chosen) ? chosen : (order[0] ?? null);

  useEffect(() => {
    if (openId) onOpened(openId);
    // Only a change of person counts as opening them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  useEffect(() => {
    if (!LIVE || !openId) return undefined;
    const set = setOfCandidate(openId);
    if (!set) return undefined;
    let current = true;
    if (candidateById(openId)?.inWorkspace === true || !set.campaignId) {
      getCandidate(openId)
        .then((d) => current && updateCandidate(candidateFromDetail(d)))
        .catch(() => undefined);
      return () => {
        current = false;
      };
    }
    agentApi
      .matchProfile(campaignId, openId)
      .then((profile) => {
        const base = set.candidates.find((c) => c.id === openId);
        if (!current || !base) return;
        const full = candidateFromMatch(
          { ...matchFromProfile(openId, profile), fullName: base.name, headline: base.headline, stage: profile.stage ?? "judged" },
          { criteria: set.criteria, profile, campaignId },
        );
        /* The profile read carries no "when and how they were found": those come from the list. Without them the
           person fell out of their batch into "Earlier" at the foot of the feed the moment they were opened. */
        updateCandidate({
          ...full,
          ...(base.foundAt !== undefined ? { foundAt: base.foundAt } : {}),
          ...(base.foundVia !== undefined ? { foundVia: base.foundVia } : {}),
          ...(base.newToMe ? { newToMe: true } : {}),
          ...(base.listedAsFound ? { listedAsFound: true } : {}),
        });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [openId, campaignId]);

  const open = useCallback((id: string) => {
    setClosedByHand(false);
    setOpenId(id);
  }, []);
  const close = useCallback(() => {
    setClosedByHand(true);
    setOpenId(null);
  }, []);

  const index = openId ? order.indexOf(openId) : -1;
  const step = (by: 1 | -1) => {
    const next = index >= 0 ? order[index + by] : undefined;
    return next ? () => open(next) : undefined;
  };

  return { openId, open, close, step, position: index >= 0 ? { index, total: order.length } : null };
}
