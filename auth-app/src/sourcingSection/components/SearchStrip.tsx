import { CaretDown, Check, UserPlus } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Loader } from "../../components/Loader";
import type { SourceMode } from "../../sources";
import { costWords, SEARCH_MAX, SEARCH_MIN, SEARCH_SIZES } from "../model/words";

/** A typed count held to what one search may ask for. */
export const clampCount = (n: number): number => (Number.isFinite(n) ? Math.min(SEARCH_MAX, Math.max(SEARCH_MIN, Math.round(n))) : SEARCH_MIN);

/**
 * "Find 20 more": the page's one call to action, a split button. The main part searches for more people with the filters on
 * the left; the caret opens a short menu to search for 10, 20 or 50 instead, each said in plain words (a quick look,
 * recommended, a wide sweep). A verb and a number a person reads at once, instead of a bare count field beside "Search"
 * (owner, 11 Dec 2026; the way Juicebox's "Evaluate more" picks its batch in a menu).
 */
export function SearchAction({ mode, count, onCount, onSearch, searching, disabled }: {
  mode: SourceMode;
  count: number;
  onCount: (n: number) => void;
  /** Searches for this many people. */
  onSearch: (count: number) => void;
  searching: boolean;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  /* The "Other amount" field in the menu, as typed. */
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const n = clampCount(count);

  useEffect(() => {
    if (!open) return undefined;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const go = (size: number) => {
    setOpen(false);
    if (size !== count) onCount(size);
    if (!searching && !disabled) onSearch(size);
  };
  const off = disabled || searching;

  return (
    <div className="snc-fm" ref={box}>
      <button type="button" className="snc-fm-go" disabled={off} onClick={() => go(n)} title={mode === "apollo" || mode === "all" ? costWords(mode, n) : "Search with the filters on the left"}>
        {searching ? <Loader size="sm" tone="inherit" /> : <UserPlus size={16} weight="bold" aria-hidden="true" />}
        {searching ? "Finding people" : `Find ${n} more`}
      </button>
      <button
        type="button"
        className="snc-fm-pick"
        disabled={off}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Choose how many people to find"
        onClick={() => setOpen((o) => !o)}
      >
        <CaretDown size={13} weight="bold" aria-hidden="true" />
      </button>
      {open && (
        <div className="snc-fm-menu" role="menu" aria-label="How many people to find">
          {SEARCH_SIZES.map((s) => (
            <button key={s.n} type="button" role="menuitemradio" aria-checked={s.n === n} className="snc-fm-item" onClick={() => go(s.n)}>
              <span className="snc-fm-n">Find {s.n} more</span>
              <span className="snc-fm-hint">{s.hint}</span>
              {s.n === n && <Check size={14} weight="bold" aria-hidden="true" />}
            </button>
          ))}
          <form
            className="snc-fm-own"
            onSubmit={(e) => {
              e.preventDefault();
              const v = Number(typed);
              if (typed.trim() && Number.isFinite(v)) go(clampCount(v));
            }}
          >
            <label className="snc-fm-own-field">
              <span>Other amount</span>
              <input
                type="number"
                inputMode="numeric"
                min={SEARCH_MIN}
                max={SEARCH_MAX}
                value={typed}
                placeholder={`1 to ${SEARCH_MAX}`}
                aria-label={`How many people to find, 1 to ${SEARCH_MAX}`}
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
            <button type="submit" className="snc-fm-own-go" disabled={!typed.trim()}>
              Find
            </button>
          </form>
          {mode === "apollo" && <p className="snc-fm-foot">About 1 credit per person found</p>}
          {mode === "all" && <p className="snc-fm-foot">Half come from DB-2, about 1 credit each</p>}
        </div>
      )}
    </div>
  );
}

/**
 * The one line under the toolbar, there only when it says something: a search under way, how one ended, or why one couldn't.
 */
export function SearchNote({ problem }: { searching?: boolean; problem: string | null; outcome?: string | null }) {
  /* Only what went wrong: a running search shows in the list itself, and how it ended is said once as a toast (owner, 14 Dec 2026). */
  const note = problem;
  if (!note) return null;
  return (
    <p className={`snc-note${problem ? " is-problem" : ""}`} role={problem ? "alert" : "status"}>
      <span>{note}</span>
    </p>
  );
}
