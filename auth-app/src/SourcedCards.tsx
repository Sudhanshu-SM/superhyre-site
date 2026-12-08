import { useEffect, useMemo, useRef, useState } from "react";
import type { CandidateSet } from "./liveCandidate";
import { SourcedRow } from "./SourcedRow";
import type { Verdict } from "./sourcing";
import "./sourcing.css";

/**
 * The campaign's Sourced page as the chat's own person cards: the same card (who, experience, education, skills, one line on
 * why), in a grid, with a tab for each pile (all, to review, shortlisted, rejected). Twenty first, then more each time the end
 * of the list comes into view. A card opens the profile beside the list, and the profile's arrows walk the pile shown.
 */

type Filter = "new" | "all" | "todo" | "shortlisted" | "rejected";

/** Cards drawn first, and how many more reaching the end adds. */
const FIRST = 20;
const STEP = 20;

const TABS: ReadonlyArray<readonly [Filter, string]> = [
  ["new", "New"],
  ["all", "All"],
  ["todo", "To review"],
  ["shortlisted", "Shortlisted"],
  ["rejected", "Rejected"],
];

const EMPTY: Record<Filter, string> = {
  new: "Nothing new.",
  all: "No one found yet.",
  todo: "Everyone has a decision. Nothing left to review.",
  shortlisted: "Nobody shortlisted yet.",
  rejected: "Nobody rejected yet.",
};

export function SourcedCards({
  set, verdicts: made, onVerdict, activeId, onOpen, scoring = false, onScoreRest, autoSelect = false, seen, onMarkAllSeen, nothingNew,
}: {
  set: CandidateSet;
  verdicts: Readonly<Record<string, Verdict>>;
  onVerdict: (id: string, v: Verdict | null) => void;
  activeId: string | null;
  /** `auto`: put beside the list on arrival, not opened by the person (it does not clear "New"). */
  onOpen: (id: string, ids: readonly string[], auto?: boolean) => void;
  /** People are being read right now: said, and nothing to press. */
  scoring?: boolean;
  onScoreRest?: (() => void) | undefined;
  /** The first person's profile opens as soon as the list is there (once per campaign). */
  autoSelect?: boolean;
  /** People opened in this visit: their "New" is gone at once, before the server is read again. */
  seen?: ReadonlySet<string>;
  /** Clears every "New" at once. */
  onMarkAllSeen?: () => void;
  /** What the New tab says when it is empty ("Nothing new. Automated search looks again at 2 pm."). */
  nothingNew?: string;
}): JSX.Element {
  /* What the server says was decided, with this session's calls on top: a decided person stays in the counts. */
  const verdicts = useMemo<Readonly<Record<string, Verdict>>>(() => ({ ...(set.decisions ?? {}), ...made }), [set.decisions, made]);
  /* Rows keep the place they had when the page opened: shortlisting or rejecting someone does not move them, so the recruiter does
     not lose their place. People who arrive later go to the end; the order is the server's again on the next visit. */
  const placed = useRef(new Map<string, number>());
  const all = useMemo(() => {
    const at = placed.current;
    for (const c of set.candidates) if (!at.has(c.id)) at.set(c.id, at.size);
    return [...set.candidates].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
  }, [set.candidates]);
  const isNew = (c: (typeof all)[number]) => !!c.newToMe && !seen?.has(c.id);
  const anyNew = all.some(isNew);
  /* The New tab leads while there is something new on arrival; otherwise All. */
  const [filter, setFilter] = useState<Filter>(() => (anyNew ? "new" : "all"));
  const [limit, setLimit] = useState(FIRST);
  const list = all.filter((c) => {
    const v = verdicts[c.id];
    // Under New, someone opened in this visit keeps their place (without the tag) until the list is read again.
    if (filter === "new") return !!c.newToMe;
    if (filter === "all") return true;
    if (filter === "todo") return !v;
    return v === filter;
  });
  const counts: Record<Filter, number> = {
    new: all.filter(isNew).length,
    all: all.length,
    todo: all.filter((c) => !verdicts[c.id]).length,
    shortlisted: all.filter((c) => verdicts[c.id] === "shortlisted").length,
    rejected: all.filter((c) => verdicts[c.id] === "rejected").length,
  };
  /* Under All and To review, the people not opened yet come first; the rest keep their order. */
  const ordered = filter === "all" || filter === "todo" ? [...list.filter(isNew), ...list.filter((c) => !isNew(c))] : list;
  const shown = ordered.slice(0, limit);
  const left = list.length - shown.length;
  const ids = ordered.map((c) => c.id);
  const unscored = all.filter((c) => c.scored === false).length;
  const asFound = all.filter((c) => c.scored === false && c.listedAsFound).length;

  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (left <= 0) return;
    const end = endRef.current;
    if (!end || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((seen) => {
      if (seen.some((e) => e.isIntersecting)) setLimit((n) => n + STEP);
    }, { rootMargin: "0px 0px 600px 0px" });
    io.observe(end);
    return () => io.disconnect();
  }, [left, shown.length]);

  /* The first person beside the list, once per campaign: someone who closes the profile has chosen to read the list alone. */
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!autoSelect || activeId || ordered.length === 0 || opened.current === (set.campaignId ?? "list")) return;
    opened.current = set.campaignId ?? "list";
    onOpen(ordered[0]!.id, ordered.map((c) => c.id), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSelect, all.length]);

  return (
    <section className="spc" aria-label="People found">
      <div className="spc-bar">
        <div className="spc-tabs" role="tablist" aria-label="Show">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              className={`spc-tab${filter === id ? " is-on" : ""}`}
              onClick={() => { setFilter(id); setLimit(FIRST); }}
            >
              {label}
              <span className="spc-tab-n">{counts[id]}</span>
            </button>
          ))}
        </div>
        {counts.new > 0 && onMarkAllSeen && (
          <button type="button" className="spc-seen" onClick={onMarkAllSeen}>Mark all seen</button>
        )}
        {unscored > 0 && (
          <p className="spc-note" role="status">
            {scoring
              ? <><b>{unscored}</b> still to read. People move into place as each group is scored.</>
              : asFound === unscored
                ? <><b>{unscored}</b> listed in the order they were found, not scored.</>
                : <><b>{unscored}</b> not read closely yet, ordered by keywords, years and place.</>}
            {!scoring && onScoreRest && <button type="button" className="rep-opt" onClick={onScoreRest}>Score the rest</button>}
          </p>
        )}
      </div>

      {list.length === 0 ? (
        <p className="spc-empty">{filter === "new" && nothingNew ? nothingNew : EMPTY[filter]}</p>
      ) : (
        <ul className="spc-rows spc-list">
          {shown.map((c, i) => (
            <li key={c.id} style={{ animationDelay: `${Math.min(i % STEP, 8) * 30}ms` }}>
              <SourcedRow
                c={c}
                verdict={verdicts[c.id]}
                onVerdict={(v) => onVerdict(c.id, v)}
                onOpen={() => onOpen(c.id, ids)}
                selected={c.id === activeId}
                fresh={isNew(c)}
                reason={c.scored === false ? "" : (set.reasons[c.id] ?? "")}
                criteria={c.scored === false ? [] : set.criteria.map((x) => x.text)}
              />
            </li>
          ))}
        </ul>
      )}
      {list.length > 0 && (
        <div ref={endRef} className="spc-end" aria-live="polite">
          {left > 0 ? `Loading ${Math.min(left, STEP)} more of ${left}` : list.length > FIRST ? `All ${list.length} shown` : ""}
        </div>
      )}
    </section>
  );
}
