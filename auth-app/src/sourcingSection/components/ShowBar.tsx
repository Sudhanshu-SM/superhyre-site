import { BookmarkSimple, CaretDown, Check, Checks, DownloadSimple, FileCsv, FileXls, MagnifyingGlass, X } from "@phosphor-icons/react";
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
export function ShowBar({ show, onChange, counts, shortlisted, newCount, newTotal, onMarkAllSeen, hasPeople, action, exportCount = 0, onExport }: {
  show: ShowState;
  onChange: (next: ShowState) => void;
  /** How many each fit tab holds. */
  counts: Record<FitShown, number>;
  /** How many are shortlisted: the Shortlisted list's count. */
  shortlisted: number;
  newCount: number;
  /** How many came in new on this visit: the count works down from it, and at none left it reads "All seen". */
  newTotal: number;
  /** Clears every New here. */
  onMarkAllSeen?: () => void;
  /** Anyone found yet: without them only the action shows. */
  hasPeople: boolean;
  /** At the right end, after a divider: the search action. */
  action: ReactNode;
  /** How many people the list on screen holds: what an export would carry. */
  exportCount?: number;
  /** Downloads the list on screen, in its order. */
  onExport?: (format: "csv" | "xlsx") => void;
}) {
  const set = <K extends keyof ShowState>(key: K, value: ShowState[K]) => onChange({ ...show, [key]: value });
  const onList = show.list === "shortlisted";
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
          <div className="snc-fits" role="radiogroup" aria-label="Which people">
            {FIT_TABS.filter(([v]) => v === "all" || counts[v] > 0 || show.fit === v).map(([v, words]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={!onList && show.fit === v}
                className={`snc-fit-tab${!onList && show.fit === v ? " is-on" : ""}`}
                onClick={() => onChange({ ...show, list: "waiting", fit: v })}
              >
                {words}
                <span className="snc-fit-n">{counts[v]}</span>
              </button>
            ))}
            {/* The people already shortlisted, as their own list after the fit tabs (owner, 14 Dec 2026). */}
            <span className="snc-fits-gap" aria-hidden="true" />
            <button
              type="button"
              role="radio"
              aria-checked={onList}
              className={`snc-fit-tab is-shortlist${onList ? " is-on" : ""}`}
              onClick={() => onChange({ ...show, list: "shortlisted" })}
            >
              <BookmarkSimple size={14} weight={onList ? "fill" : "bold"} aria-hidden="true" />
              Shortlisted
              <span key={shortlisted} className="snc-fit-n is-bump">{shortlisted}</span>
            </button>
          </div>

          {!onList && (newCount > 0 || show.newOnly) && (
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
          {!onList && newCount === 0 && newTotal > 0 && !show.newOnly && (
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
          {onExport && <ExportMenu count={exportCount} onExport={onExport} />}
        </div>
      )}
      <div className="snc-tools-act">{action}</div>
    </div>
  );
}

/** "Export": the people on screen, as they are listed, to a CSV or an Excel file. */
function ExportMenu({ count, onExport }: { count: number; onExport: (format: "csv" | "xlsx") => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const pick = (f: "csv" | "xlsx") => { setOpen(false); onExport(f); };
  const who = `${count} ${count === 1 ? "person" : "people"}, in this order`;
  return (
    <span className="snc-exp" ref={box}>
      <button type="button" className="snc-exp-btn" aria-haspopup="menu" aria-expanded={open} aria-label="Export" title="Export" disabled={count === 0} onClick={() => setOpen((o) => !o)}>
        <DownloadSimple size={15} weight="bold" aria-hidden="true" />
        <span className="snc-exp-word">Export</span>
      </button>
      {open && (
        <span className="snc-exp-menu" role="menu">
          <button type="button" role="menuitem" className="snc-exp-item" onClick={() => pick("xlsx")}>
            <FileXls size={18} aria-hidden="true" />
            <span><b>Excel</b><small>{who}</small></span>
          </button>
          <button type="button" role="menuitem" className="snc-exp-item" onClick={() => pick("csv")}>
            <FileCsv size={18} aria-hidden="true" />
            <span><b>CSV</b><small>{who}</small></span>
          </button>
        </span>
      )}
    </span>
  );
}
