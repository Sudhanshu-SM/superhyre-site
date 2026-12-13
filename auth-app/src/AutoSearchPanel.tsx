import { CaretDown, Funnel, X } from "@phosphor-icons/react";
import { type CSSProperties, useCallback, useEffect, useState } from "react";
import { AUTO_LIMITS, MONTHLY_PROFILES, NO_DAY_MAX, type AutoSearchSettings, type AutoSearchView, actOnAutoSearch, readAutoSearch, saveAutoSearch } from "./api/autoSearch";
import { type FrontierView, frontierApi, type TreeGroup } from "./api/frontier";
import { type AutoSearchAnchor, onOpenAutoSearch, openFiltersAt } from "./autoSearchOpen";
import { Segmented, Stepper, Switch } from "./autoControls";
import { creditWords } from "./autoSearchWords";
import { Loader } from "./components/Loader";
import { useCampaignFilters } from "./campaignFilters";
import { refreshCampaign, useCampaignRow } from "./campaignStore";
import { SearchTree } from "./SearchTree";
import "./autoSearchPanel.css";

/**
 * Automated search for one campaign: the one place it is set up, changed and followed (docs/plans/automated-sourcing-frontier.md, A1).
 * It slides out beside the sidebar, so the chat stays in view. Off, it opens filled in, and "Start searching" is the only press needed.
 * On, how far it has got comes first: how many of the sector's companies it has searched, and the people each gave.
 *
 * Mounted once (AutoSearchHost); whatever offers it calls `openAutoSearch(campaignId)`.
 */

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function AutoSearchHost() {
  const [open, setOpen] = useState<{ campaignId: string; anchor?: AutoSearchAnchor; key: number } | null>(null);
  useEffect(() => onOpenAutoSearch(({ campaignId, anchor }) => setOpen({ campaignId, anchor, key: Date.now() })), []);
  if (!open) return null;
  return <AutoSearchPanel key={open.key} campaignId={open.campaignId} anchor={open.anchor} onClose={() => setOpen(null)} />;
}

const PANEL_W = 360;
const EDGE = 12;

/** Opened from a button: right under it, its right edge lined up with the button's, kept on screen (owner, 10 Dec: "open near
 *  the Settings button, not at the top left"). Without a button it keeps its place beside the sidebar (the CSS default). */
function placeUnder(a: AutoSearchAnchor | undefined): CSSProperties | undefined {
  if (!a) return undefined;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.min(Math.max(EDGE, a.right - PANEL_W), vw - PANEL_W - EDGE);
  const top = Math.min(a.bottom + 8, vh - 240);
  return { top, left, maxHeight: vh - top - EDGE, maxWidth: vw - 2 * EDGE };
}

function AutoSearchPanel({ campaignId, anchor, onClose }: { campaignId: string; anchor?: AutoSearchAnchor; onClose: () => void }) {
  const row = useCampaignRow(campaignId);
  const filters = useCampaignFilters(campaignId);
  const [view, setView] = useState<AutoSearchView | null>(null);
  const [draft, setDraft] = useState<AutoSearchSettings | null>(null);
  const [walk, setWalk] = useState<FrontierView | null>(null);
  const [busy, setBusy] = useState<null | "start" | "act" | "save">(null);
  const [error, setError] = useState<string | null>(null);

  const readWalk = useCallback(() => frontierApi.read(campaignId).then(setWalk, () => setWalk(null)), [campaignId]);
  useEffect(() => {
    let live = true;
    readAutoSearch(campaignId).then(
      (v) => { if (live) { setView(v); setDraft(v.settings); } },
      (e: unknown) => live && setError(e instanceof Error ? e.message : "Couldn't load automated search."),
    );
    void readWalk();
    return () => { live = false; };
  }, [campaignId, readWalk]);

  /* While it searches, the counts move when a batch finishes: read again every half minute while the panel is open. */
  useEffect(() => {
    const t = window.setInterval(() => void readWalk(), 30_000);
    return () => window.clearInterval(t);
  }, [readWalk]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onClose]);

  // The campaign row is kept current (the chat list asks again while it looks); the panel's own read is the fallback.
  const status = (row?.autoSearch as AutoSearchView["status"] | undefined) ?? view?.status ?? null;
  const on = !!status && status.state !== "off";
  const readOnly = view?.holder === "teammate";

  /* Where it looks is the campaign's filters, set in the panel beside the chat, never here (owner, 8 Dec: "it should be taken from
     the right side filters. This creates confusion"). */
  const industries = list(filters.applied.industry);
  const settingsDirty = !!view && !!draft && JSON.stringify(view.settings) !== JSON.stringify(draft);
  const dirty = settingsDirty;
  const walkOn = walk?.enabled !== false;
  // Competitors alone are enough to start with: the sector is only needed when there are none (SearchTree.tsx).
  const needsSector = walkOn && industries.length === 0 && !walk?.tree?.competitors.length;

  const run = async (kind: "start" | "act" | "save", f: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await f();
      refreshCampaign(campaignId);
      await readWalk();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  };
  const start = () => void run("start", async () => {
    if (!draft) return;
    setView(await saveAutoSearch(campaignId, { ...draft, on: true }));
    // The company list is bought now that the search is on, never for looking at the panel.
    await frontierApi.refresh(campaignId).catch(() => undefined);
  });
  const save = () => void run("save", async () => {
    if (!draft) return;
    if (settingsDirty) setView(await saveAutoSearch(campaignId, { ...draft, on }));
  });
  const discard = () => { if (view) setDraft(view.settings); };
  const act = (action: "pause" | "resume" | "run_now" | "off") => void run("act", async () => {
    setView(action === "off" ? await saveAutoSearch(campaignId, { on: false }) : await actOnAutoSearch(campaignId, action));
  });

  const set = (patch: Partial<AutoSearchSettings>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const unlimited = !!draft && draft.dayMax >= NO_DAY_MAX;
  const weekCredits = draft ? Math.max(1, Math.round(draft.dayMax * 7 * 0.03)) : 0;
  const locked = readOnly || busy !== null;

  const settings = draft && (
    <section className="asx-set" aria-labelledby="asx-set-h">
      <h3 className="asx-h" id="asx-set-h">Settings</h3>
      {(<>
      <div className="asx-rows">
        {/* No days or hours to choose (owner, 11 Dec 2026): it looks at any time, every day. Per day can be left open. */}
        <div className="asx-row">
          <span className="asx-k">Per day</span>
          <span className="asx-v asx-perday">
            <Segmented value={unlimited ? "none" : "set"} label="A daily limit" disabled={locked}
              onChange={(v) => set({ dayMax: v === "none" ? NO_DAY_MAX : 20 })}
              options={[["none", "None"], ["set", "Up to"]]} />
            {!unlimited && (
              <Stepper value={draft.dayMax} range={AUTO_LIMITS.dayMax} label="New people a day at most" disabled={locked} onChange={(n) => set({ dayMax: n })} />
            )}
          </span>
        </div>
      </div>
      <p className="asx-cost">
        Looks any time, every day.{" "}
        {unlimited
          ? `No daily limit: it stops at ${MONTHLY_PROFILES.toLocaleString("en-IN")} people a month (about ${Math.round(MONTHLY_PROFILES * 0.03)} credits).`
          : creditWords(weekCredits)}
      </p>
      </>)}
    </section>
  );

  return (
    <>
      <div className="asx-scrim" onClick={onClose} aria-hidden="true" />
      <aside className="asx" style={placeUnder(anchor)} role="dialog" aria-label={`Automated search for ${row?.name ?? "this campaign"}`}>
        <header className="asx-top">
          <div className="asx-top-t">
            <h2 className="asx-title">Automated search</h2>
            <p className="asx-for">{row?.name}</p>
          </div>
          {on && !readOnly && (
            <span className="asx-master">
              <span>{status?.state === "paused" ? "Paused" : "On"}</span>
              <Switch on label="Automated search" disabled={busy !== null} onChange={() => act("off")} />
            </span>
          )}
          <button type="button" className="asx-x" aria-label="Close" onClick={onClose}>
            <X size={16} weight="bold" aria-hidden="true" />
          </button>
        </header>

        <div className="asx-body">
          {!view || !draft ? (
            error ? <p className="asx-err">{error}</p> : <p className="asx-wait">Loading…</p>
          ) : (
            <>
              {readOnly && <p className="asx-note">{view.holderName} set this up, so only they can change it.</p>}
              {on ? (
                <Summary status={status} walk={walk} busy={busy !== null} readOnly={readOnly} onAct={act} campaignId={campaignId} />
              ) : null}
              {walkOn && (
                <SearchTree campaignId={campaignId} readOnly={readOnly}
                  onChanged={() => void frontierApi.read(campaignId).then(setWalk, () => undefined)} />
              )}
              {settings}
            </>
          )}
        </div>

        {view && draft && !readOnly && (!on || dirty || error) && (
          <footer className="asx-foot">
            {error && <p className="asx-err" role="alert">{error}</p>}
            {!on && needsSector ? (
              // No competitors and no industry: nothing to go through yet. The industry is a filter, so it is set in the filters.
              <button type="button" className="asx-go" onClick={() => { onClose(); openFiltersAt("industry"); }}>
                <Funnel size={14} weight="bold" aria-hidden="true" /> Set the industry in Filters
              </button>
            ) : !on ? (
              <button type="button" className="asx-go" disabled={busy !== null} onClick={start}>
                {busy === "start" ? <><Loader size="sm" tone="inherit" /> Starting…</> : "Start searching"}
              </button>
            ) : dirty ? (
              <>
                <button type="button" className="asx-go" disabled={busy !== null} onClick={save}>
                  {busy === "save" ? <><Loader size="sm" tone="inherit" /> Saving…</> : "Save changes"}
                </button>
                <button type="button" className="asx-quiet" disabled={busy !== null} onClick={discard}>Discard</button>
              </>
            ) : null}
          </footer>
        )}
      </aside>
    </>
  );
}

/**
 * While it is on, the chat list's card (RailDaily.tsx) already shows the day's count and the next look, so the popover does not repeat
 * them: one row with how far through the companies it is (opens the list) and the one action, Search now or Resume. Pausing is the
 * switch in the header.
 */
function Summary({ status, walk, busy, readOnly, onAct, campaignId }: {
  campaignId: string;
  status: AutoSearchView["status"] | null;
  walk: FrontierView | null;
  busy: boolean;
  readOnly: boolean;
  onAct: (a: "pause" | "resume" | "run_now") => void;
}) {
  const [list, setList] = useState(false);
  if (!status) return null;
  const mapping = !!walk && (walk.state === "mapping" || walk.map?.state === "mapping");
  const counts = walk?.enabled !== false && walk && walk.counts.companies > 0 ? walk.counts : null;
  const words =
    status.state === "searching" ? "Looking now"
    : mapping || !counts ? "Listing companies…"
    : `${counts.searched.toLocaleString()} of ${counts.companies.toLocaleString()} companies searched`;
  return (
    <section className="asx-sum" aria-label="Where it stands">
      <div className="asx-sum-r">
        <button type="button" className="asx-sum-c" aria-expanded={list} onClick={() => setList((o) => !o)} disabled={!counts}>
          {words}
          {counts && <CaretDown size={11} weight="bold" aria-hidden="true" className={list ? "is-open" : undefined} />}
        </button>
        {!readOnly && status.state === "paused" && (
          <button type="button" className="asx-btn is-main" disabled={busy} onClick={() => onAct("resume")}>Resume</button>
        )}
        {/* Resting too (8 Dec): a rest is a wait the person can cut short; the server runs the batch now. */}
        {!readOnly && (status.state === "on" || status.state === "resting") && (
          <button type="button" className="asx-btn" disabled={busy} onClick={() => onAct("run_now")}>Search now</button>
        )}
      </div>
      {list && <AllCompanies campaignId={campaignId} tree={!!walk?.tree?.competitors.length} />}
    </section>
  );
}

function AllCompanies({ campaignId, tree }: { campaignId: string; tree: boolean }) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<"all" | TreeGroup>("all");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof frontierApi.companies>> | null>(null);
  useEffect(() => {
    const t = window.setTimeout(
      () => void frontierApi.companies(campaignId, q, 0, group === "all" ? undefined : group).then(setRows, () => setRows(null)),
      250,
    );
    return () => window.clearTimeout(t);
  }, [campaignId, q, group]);
  return (
    <div className="asx-all">
      {tree && (
        <Segmented label="Which companies" value={group} onChange={setGroup}
          options={[["all", "All"], ["competitor", "Competitors"], ["tree", "Worked before"], ["sector", "Others"]] as const} />
      )}
      <input className="asx-find" type="search" placeholder="Find a company" aria-label="Find a company" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="asx-list">
        {rows?.companies.map((c) => (
          <li key={c.name}>
            <span className="asx-co">{c.name}</span>
            <span className="asx-co-m">
              {c.peopleFound ? `${c.peopleFound} ${c.peopleFound === 1 ? "person" : "people"}` : c.status === "searching" ? "Searching" : c.status === "skipped" ? "Left out" : c.status === "done" ? "" : "Next"}
            </span>
          </li>
        ))}
      </ul>
      {rows && rows.total > rows.companies.length && <p className="asx-names is-wait">{rows.total - rows.companies.length} more; find one by name.</p>}
    </div>
  );
}

