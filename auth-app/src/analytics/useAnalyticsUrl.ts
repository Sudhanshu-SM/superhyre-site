import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseFilters, pathOfHash, queryOfHash, readRemembered, remember, type Filters } from "../analyticsFilters";
import { can, standingOf, type Standing } from "../can";
import { useSession } from "../roleStore";
import { analyticsHref, keptParams, sharedQuery, type AnalyticsRoute, type HrefOpts } from "./routes";

/**
 * An Analytics page's state, held in the address (docs/plans/analytics-section.md, 17.3).
 *
 *  - The shared filters (period, campaign, client, member, view) are the same on every page and travel with every
 *    door, row and back button. A fresh visit with none opens on the ones the person used last in this tab.
 *  - A page's own choices (`show`, `team`, `kind`...) and a jump target (`at`) live beside them.
 *  - A filter or view change replaces the history entry; moving to another page adds one, so Back leaves the page
 *    instead of stepping through every filter change.
 */

export type AnalyticsUrl = {
  filters: Filters;
  setFilters: (f: Filters) => void;
  /** A page choice from the address ("" when not set). */
  param: (key: string) => string;
  setParam: (key: string, value: string | null) => void;
  /** The address of another Analytics page, with these filters. */
  href: (route: AnalyticsRoute, opts?: HrefOpts) => string;
  /** Opens it (a new history entry). */
  go: (route: AnalyticsRoute, opts?: HrefOpts) => void;
  standing: Standing;
  selfId: string | null;
  /** Owner or admin: may open Recruiters and anyone's page (`analytics.team`). */
  seesTeam: boolean;
  /** May pick a member in the filter bar: an owner or admin. */
  canPickPerson: boolean;
};

const read = (): { path: string; query: URLSearchParams } => {
  const hash = typeof window === "undefined" ? "" : window.location.hash;
  return { path: pathOfHash(hash).replace(/\/+$/, "") || "/", query: new URLSearchParams(queryOfHash(hash)) };
};

const SHARED = ["days", "from", "to", "campaignId", "clientId", "userId", "view"];

/** Whether an address names any filter of its own (on a person's page `userId` is the person, not a filter). */
const namesFilters = (route: AnalyticsRoute, q: URLSearchParams): boolean =>
  SHARED.some((k) => q.has(k) && (k !== "userId" || route !== "analytics-person"));

export function useAnalyticsUrl(route: AnalyticsRoute): AnalyticsUrl {
  const session = useSession();
  const standing = standingOf(session);
  const seesTeam = can(standing, "analytics.team");
  const canPickPerson = seesTeam;
  const selfId = session.userId ?? null;
  const parse = useCallback((q: string | URLSearchParams) => parseFilters(q, { canPickPerson, selfId }), [canPickPerson, selfId]);

  const [state, setState] = useState(() => {
    const { path, query } = read();
    const own = namesFilters(route, query);
    /* A person's page names its person in `userId`: that is not a filter to remember. */
    const base = new URLSearchParams(own ? query : readRemembered(selfId));
    if (route === "analytics-person") base.delete("userId");
    return { path, query, filters: parse(base) };
  });
  const live = useRef(state);
  live.current = state;

  /** Writes the address for these filters and page choices, as a replacement of the entry on screen. */
  const write = useCallback((filters: Filters, query: URLSearchParams) => {
    const p = sharedQuery(route, filters);
    /* A person's page keeps its person; it is not one of the filters. */
    if (route === "analytics-person") {
      const who = query.get("userId");
      if (who) p.set("userId", who);
    }
    for (const k of keptParams(route)) {
      if (SHARED.includes(k)) continue;
      const v = query.get(k);
      if (v) p.set(k, v);
    }
    const q = p.toString();
    const target = `#${live.current.path}${q ? `?${q}` : ""}`;
    if (window.location.hash !== target) window.history.replaceState(window.history.state, "", target);
    return new URLSearchParams(q);
  }, [route]);

  /* What was remembered goes into the address, so a link copied from here carries it. */
  useEffect(() => {
    const s = live.current;
    const q = write(s.filters, s.query);
    setState((cur) => ({ ...cur, query: q }));
  }, [write]);

  /* An address followed from elsewhere (Back, a link) names its own filters and choices. */
  useEffect(() => {
    const on = () => {
      const { path, query } = read();
      if (path !== live.current.path) return;
      const base = new URLSearchParams(query);
      if (route === "analytics-person") base.delete("userId");
      const filters = namesFilters(route, query) ? parse(base) : live.current.filters;
      setState({ path, query, filters });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [parse, route]);

  const setFilters = useCallback((filters: Filters) => {
    const query = write(filters, live.current.query);
    setState((cur) => ({ ...cur, filters, query }));
    remember(selfId, { ...filters, userId: route === "analytics-person" ? null : filters.userId });
  }, [write, selfId, route]);

  const setParam = useCallback((key: string, value: string | null) => {
    const next = new URLSearchParams(live.current.query);
    if (value) next.set(key, value);
    else next.delete(key);
    const query = write(live.current.filters, next);
    setState((cur) => ({ ...cur, query }));
  }, [write]);

  const param = useCallback((key: string) => state.query.get(key) ?? "", [state.query]);
  const href = useCallback((to: AnalyticsRoute, opts?: HrefOpts) => analyticsHref(to, state.filters, opts), [state.filters]);
  const go = useCallback((to: AnalyticsRoute, opts?: HrefOpts) => {
    window.location.hash = analyticsHref(to, live.current.filters, opts);
  }, []);

  return useMemo(
    () => ({ filters: state.filters, setFilters, param, setParam, href, go, standing, selfId, seesTeam, canPickPerson }),
    [state.filters, setFilters, param, setParam, href, go, standing, selfId, seesTeam, canPickPerson],
  );
}
