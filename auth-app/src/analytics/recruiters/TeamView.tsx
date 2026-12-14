import { ArrowUpRight, CaretDown, CaretUp, UserPlus } from "@phosphor-icons/react";
import { useMemo, useState, type CSSProperties } from "react";
import type { CampaignRef, PersonRowFull } from "../../api/analytics";
import { OvCard } from "../../OverviewPanel";
import { Btn } from "../Btn";
import { fmt } from "../format";
import { couldUseAHand, goodNews } from "./rules";
import "./team.css";

/**
 * Recruiters, the team page (owner, 14 Dec 2026): everyone in the organisation and how their work is going, in the campaign
 * Overview's own pieces. First the list of everyone (a clean table: campaigns, people sourced, calls and what came of it),
 * then two bar charts side by side (people sourced, calls made), then who is on which campaign, drawn as one square a
 * campaign. Each name opens that person's own page.
 */

type Row = {
  id: string;
  name: string;
  role: string | null;
  href: string | null;
  campaigns: number;
  owned: CampaignRef[];
  on: CampaignRef[];
  sourced: number;
  sourcedPrev: number;
  shortlisted: number;
  calls: number;
  pickedUp: number;
  emails: number;
  replied: number;
  interviews: number;
  hires: number;
};

const ROLE: Readonly<Record<string, string>> = { owner: "Owner", admin: "Admin", recruiter: "Recruiter" };

export function rowsOf(people: readonly PersonRowFull[], hrefOf: (p: PersonRowFull) => string | null): Row[] {
  return people.map((p) => {
    const owned = p.campaigns?.owned ?? [];
    const on = p.campaigns?.on ?? [];
    return {
      id: p.userId ?? p.name,
      name: p.name,
      role: p.role ? (ROLE[p.role] ?? p.role) : null,
      href: hrefOf(p),
      campaigns: p.campaigns ? owned.length + on.length : p.load.campaigns,
      owned,
      on,
      sourced: p.sourced ?? 0,
      sourcedPrev: p.sourcedPrev ?? 0,
      shortlisted: p.moves.shortlisted,
      calls: p.calls.placed,
      pickedUp: p.calls.connected,
      emails: p.emails.sent,
      replied: p.emails.replied,
      interviews: p.moves.interviews,
      hires: p.moves.hires,
    };
  });
}

const sum = (rows: readonly Row[], f: (r: Row) => number) => rows.reduce((t, r) => t + f(r), 0);
const first = (name: string) => name.split(" ")[0] ?? name;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

export function TeamView({ people, hrefOf, periodLabel }: {
  people: readonly PersonRowFull[];
  hrefOf: (p: PersonRowFull) => string | null;
  /** "Last 30 days": said once, in the first section's corner. */
  periodLabel: string;
}): JSX.Element {
  const rows = useMemo(() => rowsOf(people, hrefOf), [people, hrefOf]);
  if (rows.length <= 1) {
    return (
      <div className="ax-alone">
        <p>It&rsquo;s just you so far. Invite your team and their work shows up side by side.</p>
        <Btn icon={UserPlus} href="#/teams">Invite people</Btn>
      </div>
    );
  }
  const hand = couldUseAHand(people);
  const news = goodNews(people);
  const hrefById = new Map(rows.map((r) => [r.id, r.href]));
  const notes = [...hand.map((h) => ({ ...h, good: false })), ...news.map((n) => ({ ...n, good: true }))]
    .slice(0, 5)
    .map((n) => ({ ...n, key: `${n.good ? "g" : "h"}-${n.id}`, href: hrefById.get(n.userId) ?? null }));
  const open = new Set(rows.flatMap((r) => [...r.owned, ...r.on].map((c) => c.campaignId))).size;
  const active = rows.filter((r) => r.sourced + r.calls + r.emails + r.shortlisted > 0).length;

  return (
    <div className="axt">
      <section className="ov4-sec axt-sec" aria-labelledby="axt-everyone">
        <header className="ov4-sh">
          <div><h2 id="axt-everyone">Everyone</h2></div>
          <span className="ov2-aside">{periodLabel}</span>
        </header>
        <dl className="ov4-stats">
          <div><dt>Active</dt><dd><span className="ov4-num">{fmt(active)}</span><small>/{fmt(rows.length)}</small></dd></div>
          <div><dt>Open campaigns</dt><dd><span className="ov4-num">{fmt(open)}</span></dd></div>
          <div data-tip={`The period before: ${fmt(sum(rows, (r) => r.sourcedPrev))}`}>
            <dt>People sourced</dt>
            <dd><span className="ov4-num">{fmt(sum(rows, (r) => r.sourced))}</span>{upBy(sum(rows, (r) => r.sourced), sum(rows, (r) => r.sourcedPrev))}</dd>
          </div>
          <div><dt>Calls made</dt><dd><span className="ov4-num">{fmt(sum(rows, (r) => r.calls))}</span></dd></div>
          <div><dt>Hires</dt><dd><span className="ov4-num">{fmt(sum(rows, (r) => r.hires))}</span></dd></div>
        </dl>
        <PeopleList rows={rows} />
      </section>

      <div className="axt-pair">
        <OvCard title="People sourced" className="axt-card" aside={<span className="axt-take">{sourcedTake(rows)}</span>}>
          <RankBars rows={rows} value={(r) => r.sourced} tone="sourced" label="People sourced by each person" detail={(r) => `${fmt(r.sourced)} sourced, ${fmt(r.shortlisted)} shortlisted`} />
        </OvCard>
        <OvCard title="Calls made" className="axt-card" aside={<span className="axt-take">{callsTake(rows)}</span>}>
          <RankBars
            rows={rows} value={(r) => r.calls} part={(r) => r.pickedUp} tone="calls" label="Calls each person made, and how many were picked up"
            detail={(r) => `${fmt(r.calls)} calls, ${fmt(r.pickedUp)} picked up`}
          />
          {sum(rows, (r) => r.calls) > 0 && <p className="axt-key" aria-hidden="true"><i className="is-solid" />Picked up<i className="is-soft" />Not picked up</p>}
        </OvCard>
      </div>

      <div className="axt-pair is-wide-first">
        <OvCard title="Active campaigns" className="axt-card" aside={<span className="axt-take">{open} open</span>}>
          <CampaignSquares rows={rows} />
        </OvCard>
        <OvCard title="Worth a look" className="axt-card">
          {notes.length === 0 ? <p className="axt-none">Nothing needs a hand right now.</p> : (
            <ul className="axt-notes">
              {notes.map((n) => (
                <li key={n.key} className={n.good ? "is-good" : ""}>
                  <span>{n.text}</span>
                  {n.href && <a className="ax-btn is-quiet" href={n.href} aria-label={`Open ${n.name}'s page`}>Open<ArrowUpRight size={13} aria-hidden="true" /></a>}
                </li>
              ))}
            </ul>
          )}
        </OvCard>
      </div>
    </div>
  );
}

function upBy(n: number, prev: number): JSX.Element | null {
  return n > prev ? <em>+{fmt(n - prev)}</em> : null;
}

function sourcedTake(rows: readonly Row[]): string {
  const total = sum(rows, (r) => r.sourced);
  if (total === 0) return "Nobody sourced yet";
  const top = [...rows].sort((a, b) => b.sourced - a.sourced)[0]!;
  return `${first(top.name)} sourced ${Math.round((top.sourced / total) * 100)}%`;
}

function callsTake(rows: readonly Row[]): string {
  const calls = sum(rows, (r) => r.calls);
  if (calls === 0) return "No calls yet";
  const up = sum(rows, (r) => r.pickedUp);
  return calls >= 5 ? `${Math.round((up / calls) * 100)}% picked up` : `${fmt(up)} of ${fmt(calls)} picked up`;
}

/* ── the table ── */

type SortKey = "name" | "campaigns" | "sourced" | "shortlisted" | "calls" | "emails" | "interviews" | "hires";
const COLS: ReadonlyArray<{ key: SortKey; label: string; tip?: string }> = [
  { key: "name", label: "Name" },
  { key: "campaigns", label: "Campaigns", tip: "Open campaigns they own or are on" },
  { key: "sourced", label: "Sourced", tip: "People found by searches they started" },
  { key: "shortlisted", label: "Shortlisted" },
  { key: "calls", label: "Calls", tip: "Calls made; under it, how many were picked up" },
  { key: "emails", label: "Emails", tip: "Emails sent; under it, how many got a reply" },
  { key: "interviews", label: "Interviews", tip: "People they moved to interview" },
  { key: "hires", label: "Hires" },
];

function PeopleList({ rows }: { rows: readonly Row[] }): JSX.Element {
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: "name", down: false });
  const sorted = useMemo(() => {
    const k = sort.key;
    const out = [...rows].sort((a, b) => (k === "name" ? a.name.localeCompare(b.name) : (b[k] as number) - (a[k] as number) || a.name.localeCompare(b.name)));
    return sort.down === (k === "name") ? out.reverse() : out;
  }, [rows, sort]);
  const press = (key: SortKey) => setSort((s) => (s.key === key ? { key, down: !s.down } : { key, down: key !== "name" }));
  const total = (f: (r: Row) => number) => fmt(sum(rows, f));
  return (
    <div className="axt-table-wrap">
      <table className="axt-table">
        <thead>
          <tr>
            {COLS.map((c) => {
              const on = sort.key === c.key;
              return (
                <th key={c.key} scope="col" aria-sort={on ? (sort.down ? "descending" : "ascending") : "none"} className={c.key === "name" ? "is-name" : ""}>
                  <button type="button" onClick={() => press(c.key)} title={c.tip}>
                    {c.label}
                    {on ? (sort.down ? <CaretDown size={11} weight="bold" aria-hidden="true" /> : <CaretUp size={11} weight="bold" aria-hidden="true" />) : null}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="is-name">
                {r.href ? (
                  <a href={r.href} aria-label={`Open ${r.name}'s page`}>
                    <span className="axt-face" aria-hidden="true">{initials(r.name)}</span>
                    <span className="axt-who"><b>{r.name}</b>{r.role && <small>{r.role}</small>}</span>
                    <ArrowUpRight className="axt-go" size={13} aria-hidden="true" />
                  </a>
                ) : (
                  <span className="axt-row-name">
                    <span className="axt-face" aria-hidden="true">{initials(r.name)}</span>
                    <span className="axt-who"><b>{r.name}</b>{r.role && <small>{r.role}</small>}</span>
                  </span>
                )}
              </th>
              <td>{num(r.campaigns)}</td>
              <td>{num(r.sourced)}</td>
              <td>{num(r.shortlisted)}</td>
              <td>{num(r.calls, r.calls > 0 ? `${fmt(r.pickedUp)} picked up` : null)}</td>
              <td>{num(r.emails, r.emails > 0 ? `${fmt(r.replied)} replied` : null)}</td>
              <td>{num(r.interviews)}</td>
              <td>{num(r.hires)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="is-name">Team total</th>
            <td>{fmt(new Set(rows.flatMap((r) => [...r.owned, ...r.on].map((c) => c.campaignId))).size || sum(rows, (r) => r.campaigns))}</td>
            <td>{total((r) => r.sourced)}</td>
            <td>{total((r) => r.shortlisted)}</td>
            <td>{total((r) => r.calls)}</td>
            <td>{total((r) => r.emails)}</td>
            <td>{total((r) => r.interviews)}</td>
            <td>{total((r) => r.hires)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** A number, with a quieter line under it; a zero is a quiet dash so the real numbers stand out. */
function num(n: number, under?: string | null): JSX.Element {
  if (n === 0) return <span className="axt-zero" aria-label="0">–</span>;
  return <span className="axt-n">{fmt(n)}{under && <small>{under}</small>}</span>;
}

/* ── ranked bars: one row a person, longest first, the number at the end ── */

function RankBars({ rows, value, part, tone, label, detail }: {
  rows: readonly Row[];
  value: (r: Row) => number;
  /** Drawn solid inside the bar (calls picked up); the rest of the bar is the soft tint. */
  part?: (r: Row) => number;
  tone: "sourced" | "calls";
  label: string;
  detail: (r: Row) => string;
}): JSX.Element {
  const list = [...rows].sort((a, b) => value(b) - value(a) || a.name.localeCompare(b.name));
  const max = Math.max(1, ...list.map(value));
  if (list.every((r) => value(r) === 0)) return <p className="axt-none">Nothing in this period yet.</p>;
  return (
    <ul className={`axt-bars is-${tone}`} aria-label={label}>
      {list.map((r, i) => {
        const v = value(r);
        const inner = part ? part(r) : v;
        return (
          <li key={r.id} style={{ "--i": i } as CSSProperties} title={detail(r)}>
            <span className="axt-bar-name">{r.name}</span>
            <span className="axt-bar-track" aria-hidden="true">
              {v > 0 && (
                <span className="axt-bar-fill" style={{ "--k": v / max } as CSSProperties}>
                  {part && <span className="axt-bar-part" style={{ "--p": v ? inner / v : 0 } as CSSProperties} />}
                </span>
              )}
            </span>
            <span className={`axt-bar-v${v === 0 ? " is-zero" : ""}`} aria-label={detail(r)}>{v === 0 ? "–" : fmt(v)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/* ── active campaigns: one square a campaign, solid for the ones they own ── */

const HEALTH: Readonly<Record<string, string>> = {
  filled: "filled", not_started: "not started", no_contact: "nobody contacted yet", quiet: "quiet", thin: "running thin", long_open: "open long, no hire", moving: "moving",
};
const about = (c: CampaignRef) => (c.health ? `${c.name}, ${c.health.word === "quiet" && c.health.days ? `quiet for ${c.health.days} days` : HEALTH[c.health.word]}` : c.name);

function CampaignSquares({ rows }: { rows: readonly Row[] }): JSX.Element {
  const list = [...rows].sort((a, b) => b.campaigns - a.campaigns || b.owned.length - a.owned.length || a.name.localeCompare(b.name));
  return (
    <>
      <ul className="axt-squares" aria-label="Open campaigns each person owns or is on">
        {list.map((r) => (
          <li key={r.id}>
            <span className="axt-bar-name">{r.name}</span>
            <span className="axt-sq-row">
              {r.owned.map((c) => <i key={c.campaignId} className={`is-own${c.health?.word === "quiet" || c.health?.word === "thin" ? " is-warn" : ""}`} title={`Owns: ${about(c)}`} />)}
              {r.on.map((c) => <i key={c.campaignId} className="is-on" title={`On: ${about(c)}`} />)}
              {r.campaigns === 0 && <span className="axt-sq-none">No open campaign</span>}
            </span>
            <span className="axt-sq-words">
              {r.owned.length > 0 && `${r.owned.length} own`}
              {r.owned.length > 0 && r.on.length > 0 && " · "}
              {r.on.length > 0 && `${r.on.length} on`}
            </span>
          </li>
        ))}
      </ul>
      <p className="axt-key" aria-hidden="true"><i className="is-own-key" />Owns<i className="is-on-key" />On the team<i className="is-warn-key" />Owns, quiet or thin</p>
    </>
  );
}
