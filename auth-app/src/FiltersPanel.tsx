import { ArrowCounterClockwise, CaretRight, FunnelSimple, MagnifyingGlass, MinusCircle, PlusCircle, Sparkle } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ControlView } from "./FilterControls";
import type { Value, Values } from "./filters";
import { activeCount } from "./filters";
import type { PanelGroup } from "./filtersPanel";
import { changedKeys, changeLine, changesOf, defIn, fromJd, groupOfFilter, groupSummary, looksUp, mergeAgent, panelGroups } from "./filtersPanel";
import type { Lookup } from "./FilterControls";
import { Loader } from "./components/Loader";
import type { SourceMode } from "./sources";
import { api } from "./api/client";
import "./composer.css";
import "./filtersPanel.css";

/**
 * The campaign's search filters, beside its chat (Weekday's left rail, on our right so the chat keeps its place).
 *
 * Two layers. What the last search used is the campaign's (`setup.filters` over the requirements, shared by the team). What this person
 * is changing is their own draft (`setup.filtersDraft[userId]`), saved 600ms after each edit so a reload, another campaign or a closed tab
 * keeps it. "Search again" saves the draft as the campaign's filters and runs the next search, with a line in the chat saying what changed.
 * When the agent changes a filter (the person typed "drop Pune"), the new value is put into an open draft and flashes; nothing they were
 * editing is lost.
 */
type Props = {
  campaignId: string;
  campaignName: string;
  /** What the requirements (or the brief, before there are any) put in the search. */
  base: Values;
  /** What the last search used: the base with the campaign's saved filters over it. */
  applied: Values;
  /** `setup.filtersDraft` as the campaign row has it. */
  drafts: unknown;
  meId: string;
  mode: SourceMode;
  mayChange: boolean;
  loading: boolean;
  folded: boolean;
  /** Folds or opens the panel; without it the panel has no fold arrow and always stays open (the Sourcing page). */
  onFold?: (folded: boolean) => void;
  /** Saves the filters and starts the search; rejects with what failed. */
  onSearch: (values: Values, line: string) => Promise<void>;
  /** Opens at this group ("Searched for" in the chat); `n` changes each time. */
  focus?: { group: string; n: number } | null;
};

type Status = { kind: "idle" } | { kind: "searching" } | { kind: "failed"; message: string };

const draftOf = (drafts: unknown, meId: string): Values | null => {
  if (typeof drafts !== "object" || drafts === null) return null;
  const mine = (drafts as Record<string, { values?: unknown }>)[meId];
  const v = mine?.values;
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Values) : null;
};
const othersEditing = (drafts: unknown, meId: string): number =>
  typeof drafts === "object" && drafts !== null ? Object.keys(drafts).filter((k) => k !== meId).length : 0;

/** The source's values for what is typed into one filter (GET /v1/campaigns/:id/filters/suggest). */
const lookupFor = (campaignId: string, filter: string): Lookup => async (q, signal) => {
  if (signal.aborted) return [];
  const r = await api<{ values?: unknown }>("GET", `/v1/campaigns/${campaignId}/filters/suggest?filter=${encodeURIComponent(filter)}&q=${encodeURIComponent(q)}`);
  return Array.isArray(r.values) ? r.values.filter((v): v is string => typeof v === "string") : [];
};

const saveDraft = (campaignId: string, filters: Values | null) =>
  api<{ drafts: number }>("PUT", `/v1/campaigns/${campaignId}/filters/draft`, { filters });

export function FiltersPanel(p: Props) {
  const { campaignId, applied, base, meId, mayChange } = p;
  const groups = useMemo(() => panelGroups(p.mode), [p.mode]);
  /* One lookup per filter the source completes, made once per campaign and source so the fields keep them between renders. */
  const lookups = useMemo(() => {
    const out: Record<string, Lookup> = {};
    for (const g of groups) for (const id of g.filters) if (looksUp(p.mode, id)) out[id] = lookupFor(campaignId, id);
    return out;
  }, [groups, p.mode, campaignId]);
  const [draft, setDraft] = useState<Values | null>(() => draftOf(p.drafts, meId));
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [flash, setFlash] = useState<ReadonlySet<string>>(new Set());
  const [moreQuery, setMoreQuery] = useState("");
  const dirty = useRef(false);
  const working = draft ?? applied;
  const bodyRef = useRef<HTMLDivElement>(null);

  /* Another campaign: its own draft, and its set groups open. */
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (seen.current === campaignId) return;
    seen.current = campaignId;
    dirty.current = false;
    const d = draftOf(p.drafts, meId);
    setDraft(d);
    setStatus({ kind: "idle" });
    // Every group starts closed (owner, 5 Dec): a closed group's header already says what is set in it.
    setOpen(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);
  /* The row arrives after the panel: the person's saved draft is picked up once it is there. */
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (p.loading || openedFor.current === campaignId) return;
    openedFor.current = campaignId;
    const d = draftOf(p.drafts, meId);
    if (d && !dirty.current) setDraft(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.loading, campaignId]);

  /* The agent changed the campaign's filters: what it set goes into an open draft, and the groups it touched flash. */
  const prevApplied = useRef<{ id: string; values: Values } | null>(null);
  useEffect(() => {
    const prev = prevApplied.current;
    /* Values seen while the filters are still loading are not a starting point: the JD's values replacing the stand-in
       ones as loading ends is the panel arriving, not the agent changing anything (it used to flash three groups). */
    prevApplied.current = p.loading ? null : { id: campaignId, values: applied };
    if (!prev || prev.id !== campaignId || p.loading) return;
    const keys = changedKeys(prev.values, applied);
    if (!keys.length) return;
    setDraft((d) => (d ? mergeAgent(d, applied, keys) : d));
    const touched = new Set(keys.flatMap((k) => { const g = groupOfFilter(groups, k); return g ? [g] : []; }));
    setFlash(touched);
    const t = window.setTimeout(() => setFlash(new Set()), 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, p.loading]);

  /* Each edit is kept on the server 600ms after the last one; a draft that matches what was searched is taken away. */
  const changes = useMemo(() => changesOf(applied, working), [applied, working]);
  useEffect(() => {
    if (!dirty.current || !mayChange) return undefined;
    const t = window.setTimeout(() => {
      saveDraft(campaignId, draft && changes.n > 0 ? draft : null).catch(() => { /* the next edit tries again; the footer still shows the changes */ });
    }, 600);
    return () => window.clearTimeout(t);
  }, [draft, changes.n, campaignId, mayChange]);

  const set = useCallback((id: string, v: Value) => {
    if (!mayChange) return;
    dirty.current = true;
    setStatus((s) => (s.kind === "failed" ? { kind: "idle" } : s));
    setDraft((d) => ({ ...(d ?? applied), [id]: v }));
  }, [mayChange, applied]);

  const discard = () => { dirty.current = true; setDraft(null); setStatus({ kind: "idle" }); };
  const reset = () => { dirty.current = true; setDraft(base); };
  const search = () => {
    if (status.kind === "searching" || !draft) return;
    setStatus({ kind: "searching" });
    p.onSearch(draft, changeLine(changes)).then(
      () => { dirty.current = false; setDraft(null); setStatus({ kind: "idle" }); },
      (err: unknown) => setStatus({ kind: "failed", message: err instanceof Error && err.message ? err.message : "Couldn't save the filters." }),
    );
  };

  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  /* "Searched for" in the chat opens the group it names and brings it into view. */
  useEffect(() => {
    if (!p.focus) return;
    setOpen((s) => new Set([...s, p.focus!.group]));
    const t = window.setTimeout(() => {
      bodyRef.current?.querySelector(`[data-group="${p.focus!.group}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }, 220);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.focus?.n]);

  /* Counted as the composer's Filters chip counts (one a filter), so the strip and the chip never say different numbers. */
  const count = activeCount(working);
  const anyFromJd = useMemo(() => Object.keys(working).some((id) => fromJd(id, base, working)), [working, base]);
  const offJd = useMemo(() => changesOf(base, working).n > 0, [base, working]);
  const teammates = othersEditing(p.drafts, meId);
  const nothingYet = !p.loading && count === 0 && activeCount(base) === 0;

  if (p.folded) {
    return (
      <aside className="fp is-folded" aria-label="Filters">
        <button type="button" className="fp-strip" onClick={() => p.onFold?.(false)} aria-label={`Open filters${count ? `, ${count} set` : ""}`} title="Filters">
          <FunnelSimple size={18} aria-hidden="true" />
          {count > 0 && <span className="fp-strip-n">{count}</span>}
        </button>
      </aside>
    );
  }

  return (
    <aside className="fp" aria-label="Filters">
      <header className="fp-head">
        <div className="fp-head-row">
          <h2 className="fp-title">Filters</h2>
          {p.onFold && (
            <button type="button" className="fp-fold" onClick={() => p.onFold?.(true)} aria-label="Fold the filters" title="Fold">
              <CaretRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="fp-campaign" title={p.campaignName}>{p.campaignName}</p>
        {anyFromJd && (
          <p className="fp-jd">
            <Sparkle size={11} weight="fill" aria-hidden="true" />From the JD
            {mayChange && offJd && (
              <button type="button" className="fp-link" onClick={reset}>
                <ArrowCounterClockwise size={12} weight="bold" aria-hidden="true" />Reset
              </button>
            )}
          </p>
        )}
      </header>

      <div className={`fp-body${p.loading ? " is-loading" : ""}`} ref={bodyRef} key={campaignId}>
        {nothingYet && <p className="fp-note">Filters fill in from the JD or brief.</p>}
        {!mayChange && !p.loading && <p className="fp-note">Only people on this campaign can change its filters.</p>}
        <fieldset className="fp-groups" disabled={!mayChange || p.loading}>
          {groups.map((g) =>
            p.loading ? (
              <div key={g.id} className="fp-box is-ghost" aria-hidden="true"><span className="fp-ghost-bar" /></div>
            ) : (
              <Group
                key={g.id}
                g={g}
                values={working}
                base={base}
                open={open.has(g.id)}
                flash={flash.has(g.id)}
                onToggle={() => toggle(g.id)}
                set={set}
                query={g.id === "more" ? moreQuery : ""}
                onQuery={setMoreQuery}
                lookups={lookups}
              />
            ),
          )}
        </fieldset>
      </div>

      {(changes.n > 0 || status.kind !== "idle" || teammates > 0) && mayChange && (
        <footer className="fp-foot">
          {teammates > 0 && changes.n === 0 && status.kind === "idle" && (
            <p className="fp-foot-note">{teammates === 1 ? "A teammate has" : `${teammates} teammates have`} unsearched changes here</p>
          )}
          {status.kind === "failed" && (
            <p className="fp-foot-err" role="alert">{status.message} <button type="button" className="fp-link" onClick={search}>Try again</button></p>
          )}
          {(changes.n > 0 || status.kind === "searching") && (
            <div className="fp-foot-row">
              <button type="button" className="fp-link" onClick={discard} disabled={status.kind === "searching"}>Discard</button>
              <button type="button" className="fp-go" onClick={search} disabled={status.kind === "searching"}>
                {status.kind === "searching"
                  ? <><Loader size="sm" tone="inherit" />Searching…</>
                  : <>Search again · {changes.n} {changes.n === 1 ? "change" : "changes"}</>}
              </button>
            </div>
          )}
        </footer>
      )}
    </aside>
  );
}

function Group({ g, values, base, open, flash, onToggle, set, query, onQuery, lookups }: {
  g: PanelGroup;
  values: Values;
  base: Values;
  open: boolean;
  flash: boolean;
  onToggle: () => void;
  set: (id: string, v: Value) => void;
  query: string;
  onQuery: (q: string) => void;
  lookups: Readonly<Record<string, Lookup>>;
}) {
  const summary = groupSummary(g, values);
  const jd = g.filters.some((id) => fromJd(id, base, values));
  const q = query.trim().toLowerCase();
  const shown = g.filters.filter((id) => !q || (defIn(g, id)?.label.toLowerCase().includes(q) ?? false));
  const single = g.filters.length === 1;
  const bodyId = `fp-g-${g.id}`;
  return (
    <section className={`fp-box${open ? " is-open" : ""}${flash ? " is-flash" : ""}`} data-group={g.id}>
      <button type="button" className="fp-box-head" onClick={onToggle} aria-expanded={open} aria-controls={bodyId}>
        <g.Icon size={18} className="fp-box-icon" aria-hidden="true" />
        <span className="fp-box-label">{g.label}</span>
        {!open && summary && <span className="fp-box-sum" title={summary}>{summary}</span>}
        {jd && <Sparkle size={11} weight="fill" className="fp-box-jd" aria-label="From the JD"><title>From the JD</title></Sparkle>}
        {open ? <MinusCircle size={18} className="fp-box-tog" aria-hidden="true" /> : <PlusCircle size={18} className="fp-box-tog" aria-hidden="true" />}
      </button>
      {open && (
        <div className="fp-box-body" id={bodyId}>
          {g.id === "more" && (
            <label className="fp-more-search">
              <MagnifyingGlass size={14} aria-hidden="true" />
              <input type="search" placeholder="Search filters" value={query} onChange={(e) => onQuery(e.target.value)} />
            </label>
          )}
          {shown.map((id) => {
            const def = defIn(g, id);
            if (!def) return null;
            const toggle = def.control.kind === "toggle";
            return (
              <div key={id} className={`fp-field${toggle ? " is-toggle" : ""}`}>
                {(toggle || (!single && def.label !== g.label)) && <span className="fp-field-l">{def.label}</span>}
                <ControlView c={def.control} id={`fp-${id}`} value={values[id]} onChange={(v) => set(id, v)} label={def.label} typedHints boxes lookup={lookups[id]} />
              </div>
            );
          })}
          {g.id === "more" && shown.length === 0 && <p className="fp-note">No filter matches "{query}".</p>}
        </div>
      )}
    </section>
  );
}
