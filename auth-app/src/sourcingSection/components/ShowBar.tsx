import { CaretDown, Check, Checks, MagnifyingGlass, X } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { FitShown, ShowState, SortBy } from "../model/feed";

const FIT_TABS: ReadonlyArray<readonly [FitShown, string]> = [
  ["all", "All"],
  ["strong", "Strong"],
  ["good", "Good"],
  ["partial", "Partial"],
];

const SORT_OPTIONS: ReadonlyArray<readonly [SortBy, string]> = [
  ["newest", "Newest"],
  ["fit", "Best fit"],
  ["years", "Most years"],
];

/**
 * The feed's toolbar, one row. Left: what to look at, as tabs that say how many each holds (All 19, Strong 12 …), and "5 new"
 * while some are new. Right: find a person (an icon that opens into a box), the order, and after a divider the page's action.
 * It never changes the next search (that is the filters, on the left). Owner, 11 Dec 2026: less to read, nothing that needs
 * explaining.
 */
export function ShowBar({ show, onChange, counts, newCount, newTotal, onMarkAllSeen, hasPeople, action }: {
  show: ShowState;
  onChange: (next: ShowState) => void;
  /** How many each fit tab holds. */
  counts: Record<FitShown, number>;
  newCount: number;
  /** How many came in new on this visit: the count works down from it, and at none left it reads "All seen". */
  newTotal: number;
  /** Clears every New here. */
  onMarkAllSeen?: () => void;
  /** Anyone found yet: without them only the action shows. */
  hasPeople: boolean;
  /** At the right end, after a divider: the search action. */
  action: ReactNode;
}) {
  const set = <K extends keyof ShowState>(key: K, value: ShowState[K]) => onChange({ ...show, [key]: value });
  const [finding, setFinding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const findOpen = finding || show.query !== "";
  useEffect(() => {
    if (finding) input.current?.focus();
  }, [finding]);

  return (
    <div className="snc-tools">
      {hasPeople && (
        <div className="snc-show" role="toolbar" aria-label="Show">
          <div className="snc-fits" role="radiogroup" aria-label="Fit">
            {FIT_TABS.filter(([v]) => v === "all" || counts[v] > 0 || show.fit === v).map(([v, words]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={show.fit === v}
                className={`snc-fit-tab${show.fit === v ? " is-on" : ""}`}
                onClick={() => set("fit", v)}
              >
                {words}
                <span className="snc-fit-n">{counts[v]}</span>
              </button>
            ))}
          </div>

          {(newCount > 0 || show.newOnly) && (
            <span className="snc-new-group">
              {/* Works down to none as people are opened, with a bar under it filling as it goes. */}
              <button
                type="button"
                className={`snc-new-chip${show.newOnly ? " is-on" : ""}`}
                aria-pressed={show.newOnly}
                title={`${Math.max(0, newTotal - newCount)} of ${Math.max(newTotal, newCount)} seen. ${show.newOnly ? "Show everyone" : "Show only the new people"}`}
                onClick={() => set("newOnly", !show.newOnly)}
              >
                <span key={newCount} className="snc-new-n">{newCount}</span> new
                {newTotal > newCount && (
                  <span className="snc-new-bar" aria-hidden="true">
                    <span style={{ width: `${((newTotal - newCount) / newTotal) * 100}%` }} />
                  </span>
                )}
              </button>
              {onMarkAllSeen && newCount > 0 && (
                <button type="button" className="snc-quiet-btn" onClick={onMarkAllSeen} aria-label="Mark all seen" title="Mark all seen">
                  <Checks size={16} weight="bold" aria-hidden="true" />
                </button>
              )}
            </span>
          )}
          {newCount === 0 && newTotal > 0 && !show.newOnly && (
            <span className="snc-all-seen" role="status">
              <Check size={14} weight="bold" aria-hidden="true" />
              All seen
            </span>
          )}

          <span className="snc-tools-gap" />

          {findOpen ? (
            <label className="snc-find is-open">
              <MagnifyingGlass size={15} aria-hidden="true" />
              <input
                ref={input}
                type="search"
                value={show.query}
                placeholder="Name or company"
                aria-label="Find by name or company"
                onChange={(e) => set("query", e.target.value)}
                onBlur={() => { if (!show.query) setFinding(false); }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    set("query", "");
                    setFinding(false);
                  }
                }}
              />
              {show.query && (
                <button type="button" className="snc-find-clear" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => { set("query", ""); setFinding(false); }}>
                  <X size={12} weight="bold" aria-hidden="true" />
                </button>
              )}
            </label>
          ) : (
            <button type="button" className="snc-quiet-btn" onClick={() => setFinding(true)} aria-label="Find a person" title="Find a person">
              <MagnifyingGlass size={16} weight="bold" aria-hidden="true" />
            </button>
          )}

          <label className="snc-sort" title="Order">
            <select value={show.sort} onChange={(e) => set("sort", e.target.value as SortBy)} aria-label="Order">
              {SORT_OPTIONS.map(([v, words]) => (
                <option key={v} value={v}>
                  {words}
                </option>
              ))}
            </select>
            <CaretDown size={12} weight="bold" aria-hidden="true" />
          </label>
        </div>
      )}
      <div className="snc-tools-act">{action}</div>
    </div>
  );
}
