import { CaretDown, Check, MagnifyingGlass, Plus } from "@phosphor-icons/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { CampaignRow } from "../../../campaignsData";

/** The small line under a campaign's name in the list: who it is for and who runs it. */
export function campaignByline(row: Pick<CampaignRow, "client" | "owner">): string {
  return [row.client?.trim(), row.owner?.trim() ? `by ${row.owner.trim()}` : null].filter(Boolean).join(" · ");
}

/** The campaigns whose name, company or owner holds every word typed, in the list's order. */
export function matchCampaigns(rows: readonly CampaignRow[], query: string): CampaignRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...rows];
  return rows.filter((r) => {
    const text = `${r.name} ${r.client ?? ""} ${r.owner ?? ""} ${r.location ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/**
 * The page's title is the campaign, and a press on it changes the campaign: a list with a search box, each campaign with its
 * company and who runs it in small type, so two "Backend Engineer" campaigns are told apart. Arrow keys move, Enter picks, Escape
 * closes.
 */
export function CampaignPicker({ current, rows, onPick, onNew }: {
  current: { id: string; name: string };
  rows: readonly CampaignRow[];
  onPick: (row: CampaignRow) => void;
  /** Shown as a "New campaign" button under the list when the person may create one. */
  onNew?: (() => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const shown = useMemo(() => matchCampaigns(rows, query), [rows, query]);
  const row = rows.find((r) => r.id === current.id);
  const byline = row ? campaignByline(row) : "";

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setAt(Math.max(0, rows.findIndex((r) => r.id === current.id)));
    const t = window.setTimeout(() => input.current?.focus(), 0);
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("pointerdown", away);
    };
  }, [open, rows, current.id]);

  useEffect(() => setAt(0), [query]);
  useEffect(() => {
    box.current?.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ block: "nearest" });
  }, [at]);

  const pick = (r: CampaignRow | undefined) => {
    if (!r) return;
    setOpen(false);
    if (r.id !== current.id) onPick(r);
  };

  return (
    <div className="snc-camp" ref={box}>
      <button
        type="button"
        className="snc-camp-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title="Change campaign"
      >
        <span className="snc-camp-name">{current.name}</span>
        <CaretDown size={14} weight="bold" aria-hidden="true" />
      </button>
      {byline && <span className="snc-camp-by">{byline}</span>}

      {open && (
        <div className="snc-camp-pop" role="dialog" aria-label="Change campaign">
          <label className="snc-camp-search">
            <MagnifyingGlass size={15} aria-hidden="true" />
            <input
              ref={input}
              value={query}
              placeholder="Search campaigns, companies or owners"
              aria-controls={listId}
              aria-activedescendant={shown[at] ? `${listId}-${shown[at].id}` : undefined}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(shown.length - 1, i + 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
                else if (e.key === "Enter") { e.preventDefault(); pick(shown[at]); }
                else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
              }}
            />
          </label>
          <ul className="snc-camp-list" role="listbox" id={listId} aria-label="Campaigns">
            {shown.map((r, i) => (
              <li
                key={r.id}
                id={`${listId}-${r.id}`}
                data-at={i}
                role="option"
                aria-selected={r.id === current.id}
                className={`snc-camp-row${i === at ? " is-at" : ""}${r.id === current.id ? " is-current" : ""}`}
                onPointerEnter={() => setAt(i)}
                onClick={() => pick(r)}
              >
                <span className="snc-camp-row-t">
                  <span className="snc-camp-row-name">{r.name}</span>
                  {campaignByline(r) && <span className="snc-camp-row-by">{campaignByline(r)}</span>}
                </span>
                {r.id === current.id && <Check size={14} weight="bold" aria-hidden="true" />}
              </li>
            ))}
            {shown.length === 0 && <li className="snc-camp-none">No campaign matches “{query}”.</li>}
          </ul>
          {onNew && (
            <div className="snc-camp-foot">
              <button type="button" className="snc-camp-new" onClick={() => { setOpen(false); onNew(); }}>
                <Plus size={14} weight="bold" aria-hidden="true" />New campaign
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
