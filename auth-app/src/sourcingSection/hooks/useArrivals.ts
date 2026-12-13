import { useEffect, useRef, useState } from "react";

/** How long a new card keeps its warm wash (the CSS fades it over the same time). */
const WASH_MS = 1800;

/**
 * The people who arrived since the list was last drawn, so their cards can come in with the arrival animation. The first
 * list a visit draws has no arrivals: only people who come while the page is open do (the first ones into an empty list too).
 * `ready`: the first list has been read, even if it was empty.
 */
export function useArrivals(ids: readonly string[], ready: boolean): ReadonlySet<string> {
  const known = useRef<Set<string> | null>(null);
  const timers = useRef<number[]>([]);
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  useEffect(() => {
    if (known.current === null) {
      if (ready) known.current = new Set(ids);
      return;
    }
    const seenBefore = known.current;
    const fresh = ids.filter((id) => !seenBefore.has(id));
    if (!fresh.length) return;
    for (const id of fresh) seenBefore.add(id);
    setArrived((had) => new Set([...had, ...fresh]));
    timers.current.push(
      window.setTimeout(() => setArrived((had) => new Set([...had].filter((id) => !fresh.includes(id)))), WASH_MS),
    );
  }, [ids, ready]);

  return arrived;
}
