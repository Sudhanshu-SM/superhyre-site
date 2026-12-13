import { useEffect, useRef } from "react";

export type FeedKeyActions = {
  next?: () => void;
  previous?: () => void;
  shortlist?: () => void;
  reject?: () => void;
  /** The next person not opened yet. */
  nextNew?: () => void;
};

/** Typing in a field, or holding a modifier, is never a shortcut. */
function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return e.metaKey || e.ctrlKey || e.altKey || !!t?.closest("input, textarea, select, [contenteditable='true']");
}

/**
 * The feed's keys: ↓ / J next person, ↑ / K previous, N next new, S shortlist, X reject. The open profile handles Esc and ← →
 * itself. Off while a dialog (the reject reasons) is open.
 */
export function useFeedKeys(actions: FeedKeyActions, enabled: boolean): void {
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    if (!enabled) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const { next, previous, shortlist, reject, nextNew } = latest.current;
      const run = { ArrowDown: next, j: next, ArrowUp: previous, k: previous, n: nextNew, s: shortlist, x: reject }[e.key];
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
