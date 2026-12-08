import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AUTO_LIMITS,
  type AutoSearchSettings,
  type AutoSearchView,
  actOnAutoSearch,
  readAutoSearch,
  saveAutoSearch,
} from "./api/autoSearch";
import { AutoSearchMark } from "./AutoSearchMark";
import { openAutoSearch } from "./autoSearchOpen";
import { creditWords, markWords, shortWords, statusLine } from "./autoSearchWords";
import { refreshCampaign, useCampaignRow } from "./campaignStore";
import { SOURCES, type SourceMode, sourceModeOf } from "./sources";
import "./autoSearch.css";

/**
 * Automated search's settings for one campaign, opened from the mark, the header chip, the filter panel's switch or the Sourced page.
 * Anchored under what opened it. The first switch-on opens it with the defaults filled in and the switch already on, so a yes is
 * one press; after that the panel's switch turns it on and off by itself (docs/plans/automated-search.md).
 */

const WIDTH = 400;
const GAP = 8;

/** The week's credits at a pace, as the server counts them (shared weeklyCredits): the most a day, every run day, 0.03 a profile. */
const creditsOf = (s: Pick<AutoSearchSettings, "dayMax" | "days">) =>
  Math.max(1, Math.round(s.dayMax * (s.days === "weekdays" ? 5 : 7) * 0.03));

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, Math.round(n)));

export function AutoSearchPopover({
  campaignId,
  campaignName,
  sourceMode,
  anchor,
  open,
  startOn = false,
  onClose,
}: {
  campaignId: string;
  campaignName: string;
  /** Where the campaign's searches look (its DB choice), which automated search uses too. */
  sourceMode: SourceMode;
  anchor: HTMLElement | null;
  open: boolean;
  /** Opened by switching it on: the switch shows on, and Save turns it on. */
  startOn?: boolean;
  onClose: () => void;
}) {
  const [view, setView] = useState<AutoSearchView | null>(null);
  const [draft, setDraft] = useState<AutoSearchSettings | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "act">(null);
  const [error, setError] = useState<string | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setView(null);
    setError(null);
    readAutoSearch(campaignId)
      .then((v) => {
        if (!live) return;
        setView(v);
        setDraft(v.settings);
        /* The list's status may be a tick old: the settings just read the campaign's own, so the marks catch up. */
        refreshCampaign(campaignId);
        setOn(startOn || v.status.state !== "off");
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Couldn't load the settings."));
    return () => {
      live = false;
    };
  }, [open, campaignId, startOn]);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchor?.getBoundingClientRect();
      const h = box.current?.offsetHeight ?? 420;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (!r) {
        setPos({ top: Math.max(12, (vh - h) / 2), left: Math.max(12, (vw - WIDTH) / 2) });
        return;
      }
      const below = r.bottom + GAP;
      const top = below + h <= vh - 12 ? below : Math.max(12, Math.min(r.top - GAP - h, vh - h - 12));
      const left = Math.min(Math.max(12, r.right - WIDTH), vw - WIDTH - 12);
      setPos({ top, left: Math.max(12, left) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, anchor, view]);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [open, onClose]);

  if (!open) return null;
  const readOnly = view?.holder === "teammate";
  const set = (patch: Partial<AutoSearchSettings>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const save = async () => {
    if (!draft) return;
    setBusy("save");
    setError(null);
    try {
      await saveAutoSearch(campaignId, { ...draft, on });
      refreshCampaign(campaignId);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setBusy(null);
    }
  };
  const act = async (action: "pause" | "resume" | "run_now") => {
    setBusy("act");
    setError(null);
    try {
      const v = await actOnAutoSearch(campaignId, action);
      setView(v);
      refreshCampaign(campaignId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const status = view?.status ?? null;
  const live = status && status.state !== "off";
  const footer = !live ? null : status.state === "paused" ? (
    <button type="button" className="asp-link" disabled={busy !== null || readOnly} onClick={() => void act("resume")}>Resume</button>
  ) : (
    <>
      <span className="asp-f-status" title={markWords(status) ?? undefined}>{shortWords(status)}</span>
      {!readOnly && status.state === "on" && (
        <button type="button" className="asp-link" disabled={busy !== null} onClick={() => void act("run_now")}>Search now</button>
      )}
      {!readOnly && (
        <button type="button" className="asp-link" disabled={busy !== null} onClick={() => void act("pause")}>Pause</button>
      )}
    </>
  );

  return createPortal(
    <>
      <div className="asp-scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={box}
        className="asp"
        role="dialog"
        aria-label={`Automated search for ${campaignName}`}
        style={pos ? { top: pos.top, left: pos.left } : { visibility: "hidden" }}
      >
        <header className="asp-h">
          <h2 className="asp-title">
            <span>Automated search</span>
            <b>{campaignName}</b>
          </h2>
          <label className="fd-toggle">
            <span className="asp-on">{on ? "On" : "Off"}</span>
            <input
              type="checkbox"
              checked={on}
              disabled={readOnly || !view}
              onChange={(e) => setOn(e.target.checked)}
              aria-label="Search on its own"
            />
            <span className="fd-switch" aria-hidden="true" />
          </label>
        </header>

        {!view || !draft ? (
          error ? (
            <div className="asp-b"><p className="asp-err">{error}</p></div>
          ) : (
            <div className="asp-wait" aria-label="Loading">
              <div className="asp-ghost" style={{ width: "70%" }} />
              <div className="asp-ghost" style={{ width: "55%" }} />
              <div className="asp-ghost" style={{ width: "62%" }} />
            </div>
          )
        ) : (
          <fieldset className="asp-b" disabled={readOnly} style={{ border: 0, margin: 0, minWidth: 0 }}>
            {readOnly && <p className="asp-note">{view.holderName} turned this on, so only they can change it.</p>}
            <div className="asp-row">
              <span className="asp-k">Pace</span>
              <div className="asp-v">
                <Seg
                  label="Pace"
                  value={draft.pace}
                  options={[["morning", "Every morning"], ["day", "Through the day"]]}
                  onChange={(v) => set({ pace: v })}
                />
              </div>
            </div>
            <div className="asp-row">
              <span className="asp-k">Keep ready</span>
              <div className="asp-v">
                <Num value={draft.keepReady} range={AUTO_LIMITS.keepReady} label="People to keep ready" onChange={(n) => set({ keepReady: n })} />
                <span>people waiting for you</span>
              </div>
            </div>
            <div className="asp-row">
              <span className="asp-k">At most</span>
              <div className="asp-v">
                <Num value={draft.dayMax} range={AUTO_LIMITS.dayMax} label="New profiles a day at most" onChange={(n) => set({ dayMax: n })} />
                <span>new profiles a day</span>
              </div>
            </div>
            <div className="asp-row is-top">
              <span className="asp-k">When</span>
              <div className="asp-v">
                <Seg
                  label="Days"
                  value={draft.days}
                  options={[["weekdays", "Mon–Fri"], ["daily", "Every day"]]}
                  onChange={(v) => set({ days: v })}
                />
                {draft.pace === "day" ? (
                  <span className="asp-v">
                    <input className="asp-time" type="time" value={draft.from} aria-label="From" onChange={(e) => set({ from: e.target.value })} />
                    <span>to</span>
                    <input className="asp-time" type="time" value={draft.to} aria-label="To" onChange={(e) => set({ to: e.target.value })} />
                  </span>
                ) : (
                  <span>at your daily search time</span>
                )}
              </div>
            </div>
            <div className="asp-row is-top">
              <span className="asp-k">Look in</span>
              <div className="asp-v">
                <div className="asp-look">
                  <div className="asp-look-r"><span>{SOURCES[sourceMode].label}</span><span>same as searches</span></div>
                  <div className="asp-look-r is-later"><span>Web search</span><span>coming next</span></div>
                  <div className="asp-look-r is-later"><span>GitHub</span><span>coming next</span></div>
                </div>
              </div>
            </div>
            <div className="asp-row">
              <span className="asp-k">Tell me</span>
              <div className="asp-v">
                {draft.pace === "day" ? (
                  <select className="asp-sel" value={draft.notify} aria-label="Tell me" onChange={(e) => set({ notify: e.target.value as AutoSearchSettings["notify"] })}>
                    <option value="twice">Twice a day in the Sourcing chat</option>
                    <option value="each">After each search</option>
                    <option value="off">Don't tell me</option>
                  </select>
                ) : (
                  <span>Each morning in the Sourcing chat</span>
                )}
              </div>
            </div>
            <p className="asp-cost">{creditWords(creditsOf(draft))}</p>
            {error && <p className="asp-err">{error}</p>}
          </fieldset>
        )}

        <footer className="asp-f">
          {footer ?? <span className="asp-f-status">{status ? "Off" : ""}</span>}
          <button type="button" className="asp-btn" onClick={onClose}>{readOnly ? "Close" : "Cancel"}</button>
          {!readOnly && (
            <button type="button" className="asp-btn is-go" disabled={!draft || busy !== null} onClick={() => void save()}>
              {busy === "save" ? "Saving…" : "Save"}
            </button>
          )}
        </footer>
      </div>
    </>,
    document.body,
  );
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="fd-seg asp-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, words]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} className={`fd-seg-o${v === value ? " is-on" : ""}`} onClick={() => onChange(v)}>
          {words}
        </button>
      ))}
    </div>
  );
}

function Num({ value, range, label, onChange }: { value: number; range: readonly [number, number]; label: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      className="asp-num"
      inputMode="numeric"
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 3))}
      onBlur={() => {
        const n = clamp(Number(text) || range[0], range);
        setText(String(n));
        onChange(n);
      }}
    />
  );
}

/** A mark that opens the settings: what the rail, the header chip and the lists put beside a campaign's name. */
export function AutoSearchMarkButton({
  campaignId,
  campaignName,
  sourceMode,
  status,
  size,
}: {
  campaignId: string;
  campaignName: string;
  sourceMode: SourceMode;
  status: AutoSearchView["status"] | null | undefined;
  size?: 14 | 16;
}) {
  void campaignName;
  void sourceMode;
  // The set-up is one panel beside the sidebar (AutoSearchPanel.tsx): the mark opens it.
  return <AutoSearchMark status={status} size={size} onClick={() => openAutoSearch(campaignId)} />;
}

/** The mark for a campaign by id, from the campaign store (the status comes with the campaign list): nothing while it is off. */
export function CampaignAutoMark({ campaignId, size = 16 }: { campaignId: string; size?: 14 | 16 }) {
  const row = useCampaignRow(campaignId);
  if (!row?.autoSearch || row.autoSearch.state === "off") return null;
  return (
    <AutoSearchMarkButton
      campaignId={row.id}
      campaignName={row.name}
      sourceMode={sourceModeOf(row.setup)}
      status={row.autoSearch}
      size={size}
    />
  );
}

/**
 * "Search on its own": the switch at the top of the filter panel, with the state in words under it. The first time it opens the settings
 * with the defaults filled in (and the cost line); once the campaign has settings, it turns automated search on and off in one press.
 */
export function AutoSearchSwitch({ campaignId, campaignName, sourceMode, mayChange }: {
  campaignId: string;
  campaignName: string;
  sourceMode: SourceMode;
  mayChange: boolean;
}) {
  const row = useCampaignRow(campaignId);
  const status = row?.autoSearch ?? null;
  const on = !!status && status.state !== "off";
  const saved = typeof row?.setup === "object" && row.setup !== null && "autoSearch" in row.setup;
  const [popover, setPopover] = useState<{ anchor: HTMLElement | null; startOn: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const holder = useRef<HTMLDivElement>(null);

  const flip = async (next: boolean) => {
    setError(null);
    if (next && !saved) {
      setPopover({ anchor: holder.current, startOn: true });
      return;
    }
    setBusy(true);
    try {
      await saveAutoSearch(campaignId, { on: next });
      refreshCampaign(campaignId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const words = on ? markWords(status) : "Finds people while you are away.";

  return (
    <div className="ass" ref={holder}>
      <label className="fd-toggle ass-row">
        <span className="ass-k">Search on its own</span>
        <input type="checkbox" checked={on} disabled={!mayChange || busy || !row} onChange={(e) => void flip(e.target.checked)} />
        <span className="fd-switch" aria-hidden="true" />
      </label>
      <p className="ass-sub">
        {on && <AutoSearchMark status={status} size={14} />}
        <span className="ass-words" title={error ?? words ?? undefined}>{error ?? (on ? shortWords(status) : words)}</span>
        {mayChange && (
          <button type="button" className="asp-link" onClick={() => setPopover({ anchor: holder.current, startOn: false })}>
            Settings
          </button>
        )}
      </p>
      {popover && (
        <AutoSearchPopover
          campaignId={campaignId}
          campaignName={campaignName}
          sourceMode={sourceMode}
          anchor={popover.anchor}
          startOn={popover.startOn}
          open
          onClose={() => setPopover(null)}
        />
      )}
    </div>
  );
}

/**
 * The Sourced page's line under the title: the mark and the state in words with Settings; "Widen the search" when it has searched
 * everywhere the filters allow; and, while it is off, only a quiet "Search on its own" link that opens the settings.
 */
export function SourcedAutoLine({ campaignId, campaignName, may, onWiden }: { campaignId: string; campaignName: string; may: boolean; onWiden: () => void }) {
  const row = useCampaignRow(campaignId);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [startOn, setStartOn] = useState(false);
  if (!row) return null;
  const status = row.autoSearch ?? null;
  const line = statusLine(status);
  // The set-up is one panel beside the sidebar (AutoSearchPanel.tsx).
  const open = (_el: HTMLElement, on: boolean) => openAutoSearch(campaignId, on);
  void setStartOn;
  void setAnchor;
  return (
    <p className="sal t-body-sm">
      {line ? (
        <>
          <AutoSearchMark status={status} />
          <span className="sal-words">{line}</span>
          {status?.state === "exhausted" && may && (
            <button type="button" className="asp-link" onClick={onWiden}>
              Widen the search
            </button>
          )}
          {may && <button type="button" className="asp-link sal-quiet" onClick={(e) => open(e.currentTarget, false)}>Settings</button>}
        </>
      ) : (
        may && <button type="button" className="asp-link sal-quiet" onClick={(e) => open(e.currentTarget, true)}>Turn on automated search</button>
      )}
      {anchor && (
        <AutoSearchPopover
          campaignId={campaignId}
          campaignName={campaignName}
          sourceMode={sourceModeOf(row.setup)}
          anchor={anchor}
          startOn={startOn}
          open
          onClose={() => setAnchor(null)}
        />
      )}
    </p>
  );
}

/**
 * "Want me to keep looking in the background?" once per campaign, under the first results a chat shows for it while automated search is
 * off. The turn that first shows it keeps it (stored in the browser), so it does not follow the person down the chat; Turn on opens the
 * settings, with the cost, and Not now puts it away for good.
 */
export function KeepLookingLine({ campaignId, turnKey, fresh }: { campaignId: string; turnKey: string; /** Finished just now: only such a turn may claim the offer. */ fresh: boolean }) {
  const row = useCampaignRow(campaignId);
  const key = `sh.keepLooking.${campaignId}`;
  const [owner, setOwner] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return "done";
    }
  });
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const off = !!row && (!row.autoSearch || row.autoSearch.state === "off");
  useEffect(() => {
    if (owner !== null || !off || !fresh) return;
    try {
      window.localStorage.setItem(key, turnKey);
    } catch {
      /* not worth failing over */
    }
    setOwner(turnKey);
  }, [owner, off, key, turnKey, fresh]);
  if (!row || owner !== turnKey || (!off && !anchor)) return null;
  const done = () => {
    try {
      window.localStorage.setItem(key, "done");
    } catch {
      /* not worth failing over */
    }
    setOwner("done");
  };
  return (
    <p className="akl t-body-sm">
      <span>Want me to keep looking in the background?</span>
      <button type="button" className="asp-link" onClick={() => { openAutoSearch(row.id, true); done(); }}>Turn on</button>
      <button type="button" className="asp-link akl-no" onClick={done}>Not now</button>
      {anchor && (
        <AutoSearchPopover
          campaignId={row.id}
          campaignName={row.name}
          sourceMode={sourceModeOf(row.setup)}
          anchor={anchor}
          startOn
          open
          onClose={() => {
            setAnchor(null);
            if (row.autoSearch && row.autoSearch.state !== "off") done();
          }}
        />
      )}
    </p>
  );
}
