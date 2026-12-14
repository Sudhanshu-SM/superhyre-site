import { CalendarBlank, CaretDown, Check, X } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { clampRange, DEFAULT_FILTERS, filtersKey, periodName, presetOf, RANGE_PRESETS, shortDay, ymd, type Filters, type Period } from "../analyticsFilters";
import { LIVE } from "../api/client";
import { useCampaignRows, useClients, useMemberList, useTeam } from "../campaignStore";
import "./kit/kit.css";

/**
 * The one filter bar of the Analytics section (plan 5.2), sticky under the title: period, campaign, client and (for an
 * owner or admin, on the pages that have it) member, in one row of 32 px controls. A recruiter also chooses between
 * their own work and the totals of their campaigns. A page adds its own scope filter (Team, on Recruiters) through
 * `extra`. The comparison with the period before is said once, at the right. "Clear" is there only when something is
 * off its default.
 */

type Option = { id: string; name: string };

/** A small labelled select: the label is the control's name, in the same 32 px chip. */
export function Pick({ label, value, all, options, onChange, wide = false }: {
  label: string;
  value: string | null;
  all: string;
  options: readonly Option[];
  onChange: (v: string | null) => void;
  wide?: boolean;
}): JSX.Element {
  return (
    <label className={`an-sel${wide ? " is-wide" : ""}`}>
      <span>{label}</span>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{all}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );
}

export function FilterBar({ filters, onChange, canPickPerson, withView, member = true, campaign = true, against, extra, onClearExtra, extraSet = false }: {
  filters: Filters;
  onChange: (f: Filters) => void;
  canPickPerson: boolean;
  withView: boolean;
  /** The page has the member filter (not Recruiters, not a person's page). */
  member?: boolean;
  /** The page has the campaign filter (not a campaign's own page). */
  campaign?: boolean;
  /** "14 Nov to 13 Dec, against 15 Oct to 13 Nov". */
  against?: string | null;
  extra?: ReactNode;
  /** Clear also resets the page's own scope filter. */
  onClearExtra?: () => void;
  extraSet?: boolean;
}): JSX.Element {
  const rows = useCampaignRows();
  const { clients, clientOf } = useClients();
  const members = useMemberList();
  const team = useTeam();
  const campaigns = useMemo<Option[]>(
    () => rows
      .filter((r) => !filters.clientId || clientOf[r.id] === filters.clientId)
      .map((r) => ({ id: r.id, name: r.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [rows, clientOf, filters.clientId],
  );
  const clientOptions = useMemo<Option[]>(
    () => clients.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name)),
    [clients],
  );
  const people = useMemo<Option[]>(() => {
    if (LIVE) return members.members.map((m) => ({ id: m.userId, name: m.fullName?.trim() || m.email || "A teammate" }));
    return team.map((n) => ({ id: n, name: n }));
  }, [members.members, team]);

  const changed = filtersKey(filters) !== filtersKey(DEFAULT_FILTERS) || extraSet;
  const what = filters.campaignId ? (campaigns.find((c) => c.id === filters.campaignId)?.name ?? "one campaign") : "all campaigns";

  return (
    <form className="an-tool ax-tool" aria-label="Filters" onSubmit={(e) => e.preventDefault()}>
      <div className="an-tool-row">
        <PeriodMenu period={filters.period} onChange={(period) => onChange({ ...filters, period })} />
        {campaign && <Pick
          wide
          label="Campaign"
          value={filters.campaignId}
          all="All campaigns"
          options={campaigns}
          onChange={(v) => onChange({ ...filters, campaignId: v })}
        />}
        {clientOptions.length > 0 && (
          <Pick
            label="Client"
            value={filters.clientId}
            all="All clients"
            options={clientOptions}
            onChange={(v) => onChange({
              ...filters,
              clientId: v,
              /* A campaign that is not this client's would answer with nothing. */
              campaignId: v && filters.campaignId && clientOf[filters.campaignId] !== v ? null : filters.campaignId,
            })}
          />
        )}
        {member && canPickPerson && people.length > 0 && (
          <Pick label="Recruiter" value={filters.userId} all="Everyone" options={people} onChange={(v) => onChange({ ...filters, userId: v })} />
        )}
        {extra}
        {withView && (
          <Pick
            label="Showing"
            value={filters.view === "campaigns" ? "campaigns" : null}
            all="My work"
            options={[{ id: "campaigns", name: "Everyone on my campaigns" }]}
            onChange={(v) => onChange({ ...filters, view: v === "campaigns" ? "campaigns" : "mine" })}
          />
        )}
        {changed && (
          <button type="button" className="an-clear" onClick={() => { onClearExtra?.(); onChange(DEFAULT_FILTERS); }}>
            <X size={14} aria-hidden="true" />
            Clear filters
          </button>
        )}
        {against && <span className="ax-against">{against}</span>}
      </div>
      <span className="an-sr" role="status" aria-live="polite">
        Showing {periodName(filters.period)}, {what}.
      </span>
    </form>
  );
}

/**
 * The period: one button that says what is shown ("Last 30 days", "This month", "3 Oct to 12 Oct") and opens the list
 * of named ranges with a custom range under it (the pattern Salesforce, Stripe and Mixpanel share: presets first, one
 * calendar for an exact range). A custom range is applied with its button, so half a range is never asked for.
 */
export function PeriodMenu({ period, onChange }: { period: Period; onChange: (p: Period) => void }): JSX.Element {
  const [open, setOpen] = useState(false);
  const today = ymd(new Date());
  const now = presetOf(period);
  const [draft, setDraft] = useState(() => ({
    from: period.kind === "custom" ? period.from : ymd(new Date(Date.now() - 29 * 86_400_000)),
    to: period.kind === "custom" ? period.to : today,
  }));
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (period.kind === "custom") setDraft({ from: period.from, to: period.to });
  }, [period]);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const pick = (p: Period) => { setNote(null); onChange(p); setOpen(false); };
  const apply = () => {
    const ok = clampRange(draft.from, draft.to);
    if (!ok) {
      setNote(draft.from && draft.to && draft.from <= draft.to ? "Pick a range of up to a year." : "The start day must be before the end day.");
      return;
    }
    pick({ kind: "custom", ...ok });
  };
  return (
    <div className="ak-period" ref={box}>
      <button type="button" className="an-sel ak-period-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <CalendarBlank size={14} aria-hidden="true" />
        <b>{periodName(period)}</b>
        <CaretDown size={12} aria-hidden="true" />
      </button>
      {open && (
        <div className="ak-period-pop" role="dialog" aria-label="Period">
          <ul className="ak-period-list">
            {RANGE_PRESETS.map((r) => {
              const on = now?.id === r.id;
              return (
                <li key={r.id}>
                  <button type="button" aria-pressed={on} onClick={() => pick(r.of(new Date()))}>
                    {r.label}
                    {on && <Check size={13} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="ak-period-custom">
            <p>Custom range{period.kind === "custom" && !now ? `: ${shortDay(period.from)} to ${shortDay(period.to)}` : ""}</p>
            <div className="ak-period-dates">
              <label><span>From</span><input type="date" value={draft.from} max={today} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} /></label>
              <label><span>To</span><input type="date" value={draft.to} max={today} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} /></label>
            </div>
            {note && <p className="ak-period-note" role="status">{note}</p>}
            <button type="button" className="ak-door ak-period-apply" onClick={apply}>Apply range</button>
          </div>
        </div>
      )}
    </div>
  );
}
