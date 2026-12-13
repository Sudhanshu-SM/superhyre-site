import { useCallback, useMemo, useRef, useState } from "react";
import { agentApi } from "../../api/agent";
import type { CandidateSet } from "../../liveCandidate";
import { candidateById, getSet, putSet } from "../../liveCandidates";
import { similarToReject } from "../../sourcedSimilar";
import type { Verdict } from "../../sourcing";
import { asksAfter } from "../../suggestNudge";
import { useToast } from "../../toast";
import { hiredKeptNote, takenBackNote, undoNote, withoutDecision } from "../../verdictUndo";

/** Others still waiting who are past the role's years too, offered after a rejection for experience. */
export type SimilarOffer = { ids: readonly string[]; max: number; reason: string };

export type Decisions = {
  /** Every decision: the server's, with this visit's over them. */
  all: Readonly<Record<string, Verdict>>;
  shortlist: (id: string) => void;
  /** A shortlist taken back. */
  takeBack: (id: string) => void;
  /** Asks for the reason first (the reject dialog). */
  askReject: (id: string) => void;
  rejecting: string | null;
  cancelReject: () => void;
  rejectWith: (reason: string | undefined) => void;
  similar: SimilarOffer | null;
  rejectSimilar: () => void;
  dismissSimilar: () => void;
  /** Rejections with a reason on this visit: each is a moment to suggest a filter change. */
  asked: number;
};

const firstName = (id: string) => candidateById(id)?.name.split(" ")[0] ?? "They";

/**
 * Shortlisting and rejecting people found. A decision shows at once and is sent to the server; if the server says no,
 * it is taken back. The same decision made in the chat or on the board shows here too (the list is read again).
 */
export function useDecisions({ campaignId, set, yearsMax, may }: {
  campaignId: string;
  set: CandidateSet | null;
  yearsMax: number | null;
  may: boolean;
}): Decisions {
  const toast = useToast();
  const [mine, setMine] = useState<Readonly<Record<string, Verdict>>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SimilarOffer | null>(null);
  const [asked, setAsked] = useState(0);

  const all = useMemo(() => ({ ...(set?.decisions ?? {}), ...mine }), [set?.decisions, mine]);
  const allRef = useRef(all);
  allRef.current = all;

  const mark = useCallback((ids: readonly string[], verdict: Verdict | null) => {
    setMine((had) => {
      const next = { ...had };
      for (const id of ids) {
        if (verdict) next[id] = verdict;
        else delete next[id];
      }
      return next;
    });
  }, []);

  /** A shortlist taken back: off the board, still in Candidates, and back on this page at once. */
  const takeBack = useCallback(
    (id: string) => {
      mark([id], null);
      const s = getSet(campaignId);
      if (s) putSet({ ...s, decisions: withoutDecision(s.decisions, id) });
      agentApi
        .unshortlist(campaignId, [id])
        .then((r) => {
          const note = takenBackNote(firstName(id), r);
          if (!note.done) mark([id], "shortlisted");
          toast(note.text, note.done ? "done" : "error");
        })
        .catch(() => {
          mark([id], "shortlisted");
          toast("Couldn't take them off the shortlist. Try again.", "error");
        });
    },
    [campaignId, mark, toast],
  );

  const shortlist = useCallback(
    (id: string) => {
      mark([id], "shortlisted");
      agentApi
        .shortlist(campaignId, [id])
        .then(() => toast(`Shortlisted ${firstName(id)}.`, "done", { label: "Undo", onClick: () => takeBack(id) }))
        .catch(() => {
          mark([id], null);
          toast(`Couldn't shortlist ${firstName(id)}. Try again.`, "error");
        });
    },
    [campaignId, mark, toast, takeBack],
  );

  const askReject = useCallback(
    (id: string) => {
      // A rejection is kept so matching can learn from it: it can't be undone here (shortlisting brings them back).
      const was = allRef.current[id];
      if (was === "rejected") {
        toast(undoNote(was).text, "error");
        return;
      }
      setRejecting(id);
    },
    [toast],
  );

  const rejectWith = useCallback(
    (reason: string | undefined) => {
      const id = rejecting;
      setRejecting(null);
      if (!id) return;
      const was = allRef.current[id];
      mark([id], "rejected");
      agentApi
        .reject(campaignId, [id], reason)
        .then((r) => {
          // Someone hired is not turned down from here: a hire is changed on the pipeline, where it is asked about first.
          if (r.hiredKept) {
            mark([id], was ?? null);
            toast(hiredKeptNote(firstName(id)), "error");
          }
        })
        .catch(() => {
          mark([id], was ?? null);
          toast(`Couldn't reject ${firstName(id)}. Try again.`, "error");
        });
      const decided = { ...allRef.current, [id]: "rejected" as const };
      const ids = similarToReject(getSet(campaignId)?.candidates ?? [], decided, yearsMax, candidateById(id), reason);
      setSimilar(ids.length && yearsMax !== null && reason ? { ids, max: yearsMax, reason } : null);
      if (asksAfter(reason, may)) setAsked((n) => n + 1);
    },
    [rejecting, campaignId, mark, toast, yearsMax, may],
  );

  const rejectSimilar = useCallback(() => {
    const offer = similar;
    setSimilar(null);
    if (!offer) return;
    mark(offer.ids, "rejected");
    agentApi.reject(campaignId, [...offer.ids], offer.reason).catch(() => mark(offer.ids, null));
  }, [similar, campaignId, mark]);

  return {
    all,
    shortlist,
    takeBack,
    askReject,
    rejecting,
    cancelReject: () => setRejecting(null),
    rejectWith,
    similar,
    rejectSimilar,
    dismissSimilar: () => setSimilar(null),
    asked,
  };
}
