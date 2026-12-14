import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_URL, LIVE as API_LIVE } from "../api/client";

/**
 * Sample data, for testing the section's pages with every chart and table full (owner, 14 Dec 2026). Local
 * consoles only (the API on localhost), switched with the "Sample data" button at the page's foot, which stores
 * `sh.analytics.sample` and reloads. A deployed console always reads the real API.
 */
export const CAN_SAMPLE = typeof API_URL === "string" && /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(API_URL);
const SAMPLE_KEY = "sh.analytics.sample";
export const SAMPLE = CAN_SAMPLE && (() => { try { return localStorage.getItem(SAMPLE_KEY) === "1"; } catch { return false; } })();
export function setSample(on: boolean): void {
  try { if (on) localStorage.setItem(SAMPLE_KEY, "1"); else localStorage.removeItem(SAMPLE_KEY); } catch { /* private mode */ }
  location.reload();
}
/** Whether this section reads the API (false: its fixtures answer). */
const LIVE = API_LIVE && !SAMPLE;
import { onInvalidate } from "../invalidate";
import { sectionScope } from "../sectionState";

/**
 * One read of the Analytics section (docs/plans/analytics-section.md, 17.4).
 *
 *  - Cached in memory per signed-in workspace: 20 entries, the least recently used out. An entry is fresh for 60 s;
 *    an older one is shown as it is at once and replaced when the refresh lands.
 *  - A new question (a filter changed) keeps the last answer on screen, dimmed, until the new one arrives, and aborts
 *    the read for the old question.
 *  - Read again when the window comes back after 5 minutes, and when the console says something changed
 *    (`invalidate()`: a move, an email, a call). No polling.
 *  - Without an API (design, demo and tests) the fixture answers at once.
 */

export type Read<T> = {
  /** The answer on screen: this question's, or the last one's while this one loads. */
  data: T | null;
  /** Nothing to show yet: the first visit's shimmer. */
  loading: boolean;
  /** Showing the last question's answer while this one loads: drawn dimmed. */
  dim: boolean;
  /** This question failed and there is nothing of its own to show. */
  failed: boolean;
  retry: () => void;
  /** When the figures on screen were read (epoch ms), for "As of". */
  at: number | null;
};

type Entry = { data: unknown; at: number; stale: boolean };

const MAX = 20;
export const FRESH_MS = 60_000;
const FOCUS_AFTER_MS = 5 * 60_000;
const cache = new Map<string, Entry>();
const mounted = new Set<() => void>();
let wired = false;

function remember(key: string, data: unknown): Entry {
  const e = { data, at: Date.now(), stale: false };
  cache.delete(key);
  cache.set(key, e);
  while (cache.size > MAX) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return e;
}

function peek(key: string): Entry | undefined {
  const e = cache.get(key);
  if (e) {
    cache.delete(key);
    cache.set(key, e);
  }
  return e;
}

/** Marks every entry stale and asks every mounted read to look again. */
export function staleAnalytics(): void {
  for (const e of cache.values()) e.stale = true;
  for (const fn of mounted) fn();
}

/** For tests and a sign-out: forget everything. */
export function clearAnalyticsCache(): void {
  cache.clear();
}

function wire(): void {
  if (wired || typeof window === "undefined") return;
  wired = true;
  onInvalidate(() => staleAnalytics());
}

const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === "AbortError";

/**
 * `key` names the question (path and query); `load` asks it. `fixture` answers without an API. `enabled` false waits
 * (a list below the fold).
 */
export function useAnalyticsRead<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  fixture: () => T,
  opts: { enabled?: boolean } = {},
): Read<T> {
  const enabled = opts.enabled ?? true;
  const full = `${sectionScope()}|${key}`;
  const fx = useMemo(() => (LIVE || !enabled ? null : fixture()), [full, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  const [shown, setShown] = useState<{ key: string; data: T; at: number } | null>(() => {
    const e = LIVE ? peek(full) : undefined;
    return e ? { key: full, data: e.data as T, at: e.at } : null;
  });
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  const loader = useRef(load);
  loader.current = load;

  const run = useCallback((force: boolean) => {
    if (!LIVE || !enabled) return;
    const cached = peek(full);
    if (cached) {
      setShown((cur) => (cur && cur.key === full && cur.at === cached.at ? cur : { key: full, data: cached.data as T, at: cached.at }));
      if (!force && !cached.stale && Date.now() - cached.at < FRESH_MS) return;
    }
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setPending(true);
    setFailedKey(null);
    loader.current(c.signal).then(
      (data) => {
        if (c.signal.aborted) return;
        const e = remember(full, data);
        setShown({ key: full, data, at: e.at });
        setPending(false);
      },
      (err) => {
        if (c.signal.aborted || isAbort(err)) return;
        setFailedKey(full);
        setPending(false);
      },
    );
  }, [full, enabled]);

  useEffect(() => {
    wire();
    run(false);
    return () => ctl.current?.abort();
  }, [run]);

  /* The console said something changed, or the window came back after a while: look again. */
  useEffect(() => {
    if (!LIVE || !enabled) return;
    const again = () => run(false);
    mounted.add(again);
    const onFocus = () => {
      const e = cache.get(full);
      if (e && Date.now() - e.at > FOCUS_AFTER_MS) run(true);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      mounted.delete(again);
      window.removeEventListener("focus", onFocus);
    };
  }, [run, full, enabled]);

  const retry = useCallback(() => run(true), [run]);

  if (!LIVE) {
    return { data: fx, loading: enabled && fx === null, dim: false, failed: false, retry, at: null };
  }
  const own = shown && shown.key === full ? shown : null;
  const failed = failedKey === full && !own;
  return {
    data: shown?.data ?? null,
    loading: !shown && !failed && enabled,
    dim: !!shown && !own && pending,
    failed,
    retry,
    at: own?.at ?? null,
  };
}

/** A list read a page at a time (calls, emails, moves, the day-by-day list), fetched once its section is in view. */
export type Paged<R> = {
  rows: R[];
  loading: boolean;
  failed: boolean;
  /** More rows behind the next cursor. */
  more: boolean;
  loadMore: () => void;
  retry: () => void;
  total: number | null;
};

export function usePagedRead<R>(
  key: string,
  load: (cursor: string | null, signal: AbortSignal) => Promise<{ rows: R[]; next: string | null; total?: number | null }>,
  fixture: () => { rows: R[]; next: string | null; total?: number | null },
  enabled: boolean,
): Paged<R> {
  const [s, setS] = useState<{ key: string; rows: R[]; next: string | null; total: number | null; loading: boolean; failed: boolean }>(() => {
    /* Without an API the fixture is the answer, on the first paint. */
    if (!LIVE && enabled) {
      const f = fixture();
      return { key, rows: f.rows, next: null, total: f.total ?? f.rows.length, loading: false, failed: false };
    }
    return { key: "", rows: [], next: null, total: null, loading: false, failed: false };
  });
  const ctl = useRef<AbortController | null>(null);
  const loader = useRef(load);
  loader.current = load;
  const fx = useRef(fixture);
  fx.current = fixture;

  const page = useCallback((cursor: string | null) => {
    if (!enabled) return;
    if (!LIVE) {
      const f = fx.current();
      setS({ key, rows: f.rows, next: null, total: f.total ?? f.rows.length, loading: false, failed: false });
      return;
    }
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    setS((cur) => ({ ...(cur.key === key ? cur : { key, rows: [], next: null, total: null }), loading: true, failed: false }));
    loader.current(cursor, c.signal).then(
      (r) => {
        if (c.signal.aborted) return;
        setS((cur) => ({
          key,
          rows: cursor && cur.key === key ? [...cur.rows, ...r.rows] : r.rows,
          next: r.next,
          total: r.total ?? null,
          loading: false,
          failed: false,
        }));
      },
      (err) => {
        if (c.signal.aborted || isAbort(err)) return;
        setS((cur) => ({ ...cur, key, loading: false, failed: true }));
      },
    );
  }, [key, enabled]);

  useEffect(() => {
    if (enabled && s.key !== key) page(null);
  }, [enabled, key, s.key, page]);
  useEffect(() => () => ctl.current?.abort(), []);

  const mine = s.key === key;
  return {
    rows: mine ? s.rows : [],
    loading: enabled && (!mine || s.loading),
    failed: mine && s.failed,
    more: mine && !!s.next,
    loadMore: () => { if (s.next) page(s.next); },
    retry: () => page(null),
    total: mine ? s.total : null,
  };
}

/** True once the element has come within a screen of the viewport (then stays true): lists load when scrolled to. */
export function useInView<E extends Element>(): [(el: E | null) => void, boolean] {
  const [seen, setSeen] = useState(typeof IntersectionObserver === "undefined");
  const obs = useRef<IntersectionObserver | null>(null);
  const ref = useCallback((el: E | null) => {
    obs.current?.disconnect();
    if (!el || seen || typeof IntersectionObserver === "undefined") return;
    obs.current = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setSeen(true);
        obs.current?.disconnect();
      }
    }, { rootMargin: "100% 0px" });
    obs.current.observe(el);
  }, [seen]);
  useEffect(() => () => obs.current?.disconnect(), []);
  return [ref, seen];
}
