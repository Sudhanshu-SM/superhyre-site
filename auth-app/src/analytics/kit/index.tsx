import { ArrowRight, ArrowUpRight, CaretDown, CaretUp, MagnifyingGlass, X } from "@phosphor-icons/react";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { initialsOf } from "../../ui";
import { fmt } from "../format";
import "./kit.css";

/**
 * The Analytics kit: the few parts every Analytics page is drawn from, in the console's tokens (kit.css).
 *
 *   Card      a plain panel: title, one muted line, a door at the right, the body
 *   Door      the small bordered button that opens the next page
 *   Kpis      the row of big numbers, each with its change and one plain line; a tile may open a page
 *   Big       one big number and its change
 *   Strip     the footer of a card: up to four sub-figures split by thin lines
 *   Columns   one series over time (grey, the latest orange) or a few series side by side, with a tooltip
 *   HBars     labelled horizontal bars (a funnel, a breakdown)
 *   Split     one whole in parts, with its legend
 *   List      rows inside a card, each one a door
 *   Table     a clean table, sortable, whose rows open the next page
 *
 * Colour: grey for everything, orange for the one thing that matters; email orange, calls blue, WhatsApp green when
 * channels sit side by side (checked for colour-blind readers); green and red only for a change.
 */

/* ── card and door ── */

export function Card({ title, sub, action, children, flush = false, bare = false, className, style }: {
  title: string;
  /** A card that is only a table: no visible title (its first column names it); the title stays for screen readers. */
  bare?: boolean;
  sub?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  /** The body runs to the card's edges (a list or a table). */
  flush?: boolean;
  className?: string;
  style?: CSSProperties;
}): JSX.Element {
  return (
    <section className={`ak-card${className ? ` ${className}` : ""}`} aria-label={title} style={style}>
      {bare ? (
        action && <header className="ak-card-h is-bare is-tools">{action}</header>
      ) : (
        <header className="ak-card-h">
          <div className="ak-card-t">
            <h2>{title}</h2>
            {sub && <p>{sub}</p>}
          </div>
          {action && <div className="ak-card-act">{action}</div>}
        </header>
      )}
      <div className={`ak-card-b${flush ? " is-flush" : ""}${bare ? " is-bare" : ""}`}>{children}</div>
    </section>
  );
}

export function Door({ href, children, label }: { href: string; children: ReactNode; label?: string }): JSX.Element {
  const name = label ?? (typeof children === "string" ? children : undefined);
  return (
    <a className="ak-door is-icon" href={href} aria-label={name} title={name}>
      <ArrowUpRight size={15} weight="regular" aria-hidden="true" />
    </a>
  );
}

/* ── numbers ── */

/** The change against the period before: "+4" or "+18%", green up, red down; nothing when there is no before. */
export function Delta({ n, prev, pct = false, invert = false }: { n: number; prev: number | null | undefined; pct?: boolean; invert?: boolean }): JSX.Element | null {
  if (prev === null || prev === undefined) return null;
  const d = n - prev;
  if (d === 0) return <span className="ak-delta">same as before</span>;
  const good = invert ? d < 0 : d > 0;
  const text = pct && prev > 0 ? `${d > 0 ? "+" : "−"}${Math.round((Math.abs(d) / prev) * 100)}%` : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))}`;
  return <span className={`ak-delta ${good ? "is-up" : "is-down"}`} title={`${fmt(prev)} the period before`}>{text}</span>;
}

export function Big({ value, of, prev, pct, xl = false, unit, invert = false }: {
  value: number | string;
  invert?: boolean;
  of?: number | null;
  prev?: number | null;
  pct?: boolean;
  xl?: boolean;
  unit?: string;
}): JSX.Element {
  return (
    <div className={`ak-big${xl ? " is-xl" : ""}`}>
      <span className="ak-big-v">
        {typeof value === "number" ? fmt(value) : value}
        {of ? <small> of {fmt(of)}</small> : null}
        {unit ? <small> {unit}</small> : null}
      </span>
      {typeof value === "number" && <Delta n={value} prev={prev} pct={pct} invert={invert} />}
    </div>
  );
}

export type Kpi = {
  label: string;
  value: number | string;
  of?: number | null;
  prev?: number | null;
  pct?: boolean;
  /** Fewer is better (money spent). */
  invert?: boolean;
  note?: ReactNode;
  warn?: boolean;
  href?: string;
};

export function Kpis({ items }: { items: readonly Kpi[] }): JSX.Element {
  return (
    <div className="ak-kpis" style={{ "--ak-n": items.length } as CSSProperties}>
      {items.map((k) => {
        const body = (
          <>
            <span className="ak-kpi-h">
              <span className="ak-kpi-l">{k.label}</span>
              {k.href && <ArrowUpRight size={14} className="ak-kpi-go" aria-hidden="true" />}
            </span>
            <Big value={k.value} of={k.of} prev={k.prev} pct={k.pct} invert={k.invert} />
            {k.note && <p className={`ak-note${k.warn ? " is-warn" : ""}`}>{k.note}</p>}
          </>
        );
        return k.href
          ? <a key={k.label} className="ak-kpi" href={k.href}>{body}</a>
          : <div key={k.label} className="ak-kpi">{body}</div>;
      })}
    </div>
  );
}

export type StripItem = { label: string; value: ReactNode; sub?: ReactNode; href?: string; tone?: string };

export function Strip({ items }: { items: readonly StripItem[] }): JSX.Element {
  return (
    <div className="ak-strip" style={{ "--ak-n": items.length } as CSSProperties}>
      {items.map((s) => {
        const body = (
          <>
            <span className="ak-strip-l">{s.tone && <span className={`ak-key ${s.tone}`} aria-hidden="true" />}{s.label}</span>
            <span className="ak-strip-v">{typeof s.value === "number" ? fmt(s.value) : s.value}</span>
            {s.sub && <span className="ak-strip-s">{s.sub}</span>}
          </>
        );
        return s.href ? <a key={s.label} href={s.href}>{body}</a> : <div key={s.label}>{body}</div>;
      })}
    </div>
  );
}

/* ── charts ── */

export type Series = { id: string; label: string; tone: string };
export type ColPoint = { key: string; label: string; tip: string; values: readonly number[] };

/**
 * Columns over time. One series: grey columns, the one marked `hi` orange, its number written on it. Several series:
 * side by side in each slot, each in its own colour, a legend above. Every slot has a tooltip on hover and on focus.
 */
export function Columns({ points, series, hi, height = 140, label, every = 1, showTop = "hi" }: {
  points: readonly ColPoint[];
  series: readonly Series[];
  /** The slot to draw orange (one series only). */
  hi?: number | null;
  height?: number;
  /** One sentence for a screen reader. */
  label: string;
  /** Write every nth x label (and always the last). */
  every?: number;
  /** Numbers above the columns: on the orange one, on all, or none. */
  showTop?: "hi" | "all" | "none";
}): JSX.Element {
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(1, ...points.flatMap((p) => p.values));
  const one = series.length === 1;
  const gap = points.length > 20 ? 4 : points.length > 10 ? 6 : 10;
  return (
    <figure className="ak-cols" style={{ margin: 0, "--ak-h": `${height}px`, "--ak-gap": `${gap}px` } as CSSProperties} aria-label={label}>
      <div className="ak-cols-plot" role="list" onMouseLeave={() => setOn(null)}>
        {points.map((p, i) => {
          const isHi = one && hi === i;
          const top = showTop === "all" || (showTop === "hi" && isHi);
          const tallest = Math.max(...p.values);
          return (
            <button
              key={p.key}
              type="button"
              role="listitem"
              className={`ak-col${on !== null && on !== i ? " is-dim" : ""}`}
              aria-label={`${p.tip}: ${series.map((s, j) => `${s.label} ${fmt(p.values[j] ?? 0)}`).join(", ")}`}
              onMouseEnter={() => setOn(i)}
              onFocus={() => setOn(i)}
              onBlur={() => setOn(null)}
            >
              {series.map((s, j) => {
                const v = p.values[j] ?? 0;
                return (
                  <span
                    key={s.id}
                    className={`ak-bar ${one ? (isHi ? "ak-c-accent" : "ak-c-quiet") : s.tone}${v === 0 ? " is-zero" : ""}`}
                    style={{ height: `${(v / max) * 100}%` }}
                  />
                );
              })}
              {top && tallest > 0 && (
                <span className={`ak-col-top${isHi ? " is-on" : ""}`} style={{ bottom: `${(tallest / max) * 100}%` }}>{fmt(tallest)}</span>
              )}
              {on === i && (
                <span className="ak-tip" role="tooltip">
                  <b>{p.tip}</b>
                  <ul>
                    {series.map((s, j) => (
                      <li key={s.id}>{!one && <span className={`ak-key ${s.tone}`} />}<span>{s.label}</span><span>{fmt(p.values[j] ?? 0)}</span></li>
                    ))}
                  </ul>
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className={every > 1 ? "ak-cols-x is-sparse" : "ak-cols-x"} aria-hidden="true">
        {points.map((p, i) => <span key={p.key}>{i % every === 0 || i === points.length - 1 ? p.label : ""}</span>)}
      </div>
    </figure>
  );
}

export function Legend({ items }: { items: ReadonlyArray<{ label: string; tone: string; value?: ReactNode; off?: boolean }> }): JSX.Element {
  return (
    <ul className="ak-legend">
      {items.map((i) => (
        <li key={i.label} className={i.off ? "is-off" : undefined}>
          <span className={`ak-key ${i.tone}`} aria-hidden="true" />
          {i.label}
          {i.value !== undefined && <b>{i.value}</b>}
        </li>
      ))}
    </ul>
  );
}

export type HBarItem = { id: string; label: string; value: number; sub?: string; tone?: string; href?: string };

/** Labelled horizontal bars on one start line, each ending in its number; the longest fills the track. */
export function HBars({ items, max: maxIn }: { items: readonly HBarItem[]; max?: number }): JSX.Element {
  const max = Math.max(1, maxIn ?? Math.max(0, ...items.map((i) => i.value)));
  return (
    <ul className="ak-hbars">
      {items.map((i) => {
        const body = (
          <>
            <span className="ak-hbar-l">{i.label}</span>
            <span className="ak-hbar-track"><span className={`ak-hbar-fill ${i.tone ?? "ak-c-slate"}`} style={{ width: `${(i.value / max) * 100}%` }} /></span>
            <span className="ak-hbar-v">{fmt(i.value)}{i.sub && <small>{i.sub}</small>}</span>
          </>
        );
        return <li key={i.id}>{i.href ? <a className="ak-hbar" href={i.href}>{body}</a> : <div className="ak-hbar">{body}</div>}</li>;
      })}
    </ul>
  );
}

export type SplitItem = { id: string; label: string; value: number; tone: string };

export function Split({ items, legend = true }: { items: readonly SplitItem[]; legend?: boolean }): JSX.Element {
  const total = items.reduce((t, i) => t + i.value, 0);
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className={`ak-split${total === 0 ? " is-empty" : ""}`} role="img" aria-label={items.map((i) => `${i.label} ${fmt(i.value)}`).join(", ")}>
        {total === 0 ? <span /> : items.filter((i) => i.value > 0).map((i) => <span key={i.id} className={i.tone} style={{ flexGrow: i.value }} />)}
      </div>
      {legend && <Legend items={items.map((i) => ({ label: i.label, tone: i.tone, value: fmt(i.value) }))} />}
    </div>
  );
}

/* ── rows ── */

export type ListItem = { id: string; title: ReactNode; sub?: ReactNode; subTone?: "warn" | "good"; value?: ReactNode; lead?: ReactNode; href?: string; onOpen?: () => void };

export function List({ items, empty }: { items: readonly ListItem[]; empty?: string }): JSX.Element {
  if (!items.length) return <p className="ak-empty">{empty ?? "Nothing here yet."}</p>;
  return (
    <ul className="ak-list">
      {items.map((i) => {
        const body = (
          <>
            {i.lead}
            <span className="ak-li-t">
              <b>{i.title}</b>
              {i.sub && <small className={i.subTone ? `is-${i.subTone}` : undefined}>{i.sub}</small>}
            </span>
            {i.value !== undefined && <span className="ak-li-v">{i.value}</span>}
            {(i.href || i.onOpen) && <ArrowRight size={14} className="ak-li-go" aria-hidden="true" />}
          </>
        );
        return <li key={i.id}>{i.href ? <a className="ak-li" href={i.href}>{body}</a> : i.onOpen ? <button type="button" className="ak-li" onClick={i.onOpen}>{body}</button> : <div className="ak-li">{body}</div>}</li>;
      })}
    </ul>
  );
}

export function Avatar({ name, lg = false }: { name: string; lg?: boolean }): JSX.Element {
  return <span className={`ak-av${lg ? " is-lg" : ""}`} aria-hidden="true">{initialsOf(name)}</span>;
}

export function Meter({ n, of }: { n: number; of: number }): JSX.Element {
  const share = of > 0 ? Math.min(1, n / of) : 0;
  return (
    <span className={`ak-meter${of > 0 && n >= of ? " is-full" : ""}`} title={`${n} of ${of} hired`}>
      <span className="ak-meter-track"><span className="ak-meter-fill" style={{ width: `${share * 100}%` }} /></span>
      <span className="ak-meter-n">{fmt(n)}<small>/{fmt(of)}</small></span>
    </span>
  );
}

/** Two counts in one cell: "42" over "9 replied". */
export function Two({ n, sub, tone }: { n: ReactNode; sub?: ReactNode; tone?: "warn" | "good" }): JSX.Element {
  return (
    <>
      {typeof n === "number" ? fmt(n) : n}
      {sub && <span className={`ak-sub${tone ? ` is-${tone}` : ""}`}>{sub}</span>}
    </>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
}): JSX.Element {
  return (
    <div className="ak-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Facts({ items }: { items: ReadonlyArray<{ label: string; value: ReactNode }> }): JSX.Element {
  return (
    <dl className="ak-facts">
      {items.map((i) => <div key={i.label}><dt>{i.label}</dt><dd>{i.value}</dd></div>)}
    </dl>
  );
}

/* ── the table ── */

export type Column<R> = {
  id: string;
  label: string;
  num?: boolean;
  /** What the column sorts by; without it the column does not sort. */
  sort?: (r: R) => number | string;
  cell: (r: R) => ReactNode;
  foot?: ReactNode;
  /** Fixed width in px; number columns default to 112, the first column takes what is left. */
  width?: number;
};

/**
 * A clean table: hairline rows, numbers right-aligned in tabular figures, a header that sorts. With `hrefOf` every
 * row opens its page: the first cell holds a real link (keyboard, middle click), and a click anywhere on the row
 * follows it.
 */
export function Table<R>({ rows, columns, rowKey, hrefOf, onRow, initialSort, foot, empty, label, corner, groupOf, scroll, onEnd, loadingMore = false }: {
  rows: readonly R[];
  columns: ReadonlyArray<Column<R>>;
  rowKey: (r: R) => string;
  hrefOf?: (r: R) => string | null;
  /** Instead of a page, a row opens something in place (a call sheet). */
  onRow?: (r: R) => void;
  initialSort?: { id: string; dir: "asc" | "desc" };
  foot?: boolean;
  empty?: string;
  label: string;
  /** Sits in the header's last cell, over the row arrows: the way to the whole list. */
  corner?: ReactNode;
  /** Rows in runs under a heading row (a day): the key starts a new run when it changes. */
  groupOf?: (r: R) => { key: string; label: ReactNode };
  /** The table scrolls inside this height (px) with its header kept on top, instead of growing the page. */
  scroll?: number;
  /** Called when the last row scrolls into view: the next page. */
  onEnd?: () => void;
  loadingMore?: boolean;
}): JSX.Element {
  const wrap = useRef<HTMLDivElement | null>(null);
  const end = useRef<HTMLDivElement | null>(null);
  const endFn = useRef(onEnd);
  endFn.current = onEnd;
  useEffect(() => {
    const el = end.current;
    if (!el || !onEnd || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) endFn.current?.(); }, { root: scroll ? wrap.current : null, rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [!!onEnd, scroll, rows.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sort, setSort] = useState(initialSort ?? null);
  const sorted = useMemo(() => {
    const col = sort && columns.find((c) => c.id === sort.id);
    if (!col?.sort) return rows;
    const k = col.sort;
    const dir = sort!.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = k(a), y = k(b);
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * dir;
    });
  }, [rows, columns, sort]);

  const flip = (c: Column<R>) => {
    if (!c.sort) return;
    setSort((s) => (s && s.id === c.id ? { id: c.id, dir: s.dir === "desc" ? "asc" : "desc" } : { id: c.id, dir: c.num ? "desc" : "asc" }));
  };
  const open = (href: string | null) => (e: MouseEvent<HTMLTableRowElement>) => {
    if (!href || (e.target as HTMLElement).closest("a,button")) return;
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank");
    else window.location.hash = href.replace(/^#/, "");
  };
  const key = (href: string | null) => (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (href && e.key === "Enter" && e.target === e.currentTarget) window.location.hash = href.replace(/^#/, "");
  };
  const goes = !!hrefOf || !!onRow;

  if (!rows.length) return <p className="ak-empty">{empty ?? "Nothing in this period."}</p>;
  return (
    <div ref={wrap} className={`ak-table-wrap${scroll ? " is-scroll" : ""}`} style={scroll ? { maxHeight: scroll } : undefined}>
      <table className="ak-table" aria-label={label}>
        <colgroup>
          {columns.map((c, i) => <col key={c.id} style={i === 0 ? undefined : { width: c.width ?? (c.num ? 112 : 160) }} />)}
          {goes && <col style={{ width: 44 }} />}
        </colgroup>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.id}
                className={c.num ? "is-num" : undefined}
                aria-sort={sort?.id === c.id ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                scope="col"
              >
                {c.sort ? (
                  <button type="button" onClick={() => flip(c)}>
                    {c.label}
                    <span className="ak-sort" aria-hidden="true">{sort?.id === c.id ? (sort.dir === "asc" ? <CaretUp size={10} /> : <CaretDown size={10} />) : <CaretDown size={10} />}</span>
                  </button>
                ) : c.label}
              </th>
            ))}
            {goes && (corner ? <th className="ak-corner">{corner}</th> : <th aria-hidden="true" />)}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, n) => {
            const g = groupOf?.(r);
            const head = g && (n === 0 || groupOf!(sorted[n - 1]!).key !== g.key)
              ? <tr className="ak-grp"><th scope="rowgroup" colSpan={columns.length + (goes ? 1 : 0)}>{g.label}</th></tr>
              : null;
            return <Fragment key={rowKey(r)}>{head}{rowOf(r)}</Fragment>;
          })}
        </tbody>
        {foot && (
          <tfoot>
            <tr>
              {columns.map((c) => <td key={c.id} className={c.num ? "is-num" : undefined}>{c.foot ?? ""}</td>)}
              {goes && <td />}
            </tr>
          </tfoot>
        )}
      </table>
      {onEnd && <div ref={end} className="ak-end" aria-hidden="true">{loadingMore ? <Ghost h={44} /> : null}</div>}
    </div>
  );

  function rowOf(r: R): JSX.Element {
            const href = hrefOf?.(r) ?? null;
            if (onRow) {
              return (
                <tr className="is-link" tabIndex={0} onClick={(e) => { if (!(e.target as HTMLElement).closest("a,button")) onRow(r); }} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onRow(r); }}>
                  {columns.map((c) => <td key={c.id} className={c.num ? "is-num" : undefined}>{c.cell(r)}</td>)}
                  <td className="ak-go-cell"><ArrowRight size={14} aria-hidden="true" /></td>
                </tr>
              );
            }
            return (
              <tr className={href ? "is-link" : undefined} onClick={open(href)} onKeyDown={key(href)}>
                {columns.map((c) => <td key={c.id} className={c.num ? "is-num" : undefined}>{c.cell(r)}</td>)}
                {hrefOf && <td className="ak-go-cell">{href && <ArrowRight size={14} aria-hidden="true" />}</td>}
              </tr>
            );
  }
}

/** A search box for a table: a magnifier, the words, and a clear button once there are words. */
export function Search({ value, onChange, placeholder, label }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }): JSX.Element {
  return (
    <label className="ak-search">
      <MagnifyingGlass size={15} aria-hidden="true" />
      <input type="search" value={value} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }} />
      {value && <button type="button" aria-label="Clear the search" onClick={() => onChange("")}><X size={13} /></button>}
    </label>
  );
}

/** A name cell: initials, the name as the row's link, a muted second line. */
export function Who({ name, href, sub }: { name: string; href?: string | null; sub?: ReactNode }): JSX.Element {
  return (
    <span className="ak-who">
      <Avatar name={name} />
      <span className="ak-who-t">
        {href ? <a href={href}>{name}</a> : <b>{name}</b>}
        {sub && <span className="ak-sub">{sub}</span>}
      </span>
    </span>
  );
}

/** A plain title cell (a campaign): the name as the row's link, a muted second line. */
export function Named({ name, href, sub, tone }: { name: string; href?: string | null; sub?: ReactNode; tone?: "warn" | "good" }): JSX.Element {
  return (
    <span className="ak-who-t ak-who">
      <span className="ak-who-t">
        {href ? <a href={href}>{name}</a> : <b>{name}</b>}
        {sub && <span className={`ak-sub${tone ? ` is-${tone}` : ""}`}>{sub}</span>}
      </span>
    </span>
  );
}

/** A share in words: "21%", or "–" when the base is too small to say. */
export const pctOf = (n: number, of: number, min = 1): string => (of >= min && of > 0 ? `${Math.round((n / of) * 100)}%` : "–");

/** "16 Nov" for a week's start, "Tue 8" for a day. */
export function slotLabel(start: string, grain: "day" | "week"): string {
  const d = new Date(`${start.slice(0, 10)}T12:00:00`);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
  if (grain === "week") return `${d.getDate()} ${m}`;
  return `${d.getDate()} ${m}`;
}

export const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Loading shapes for a page drawn from the kit. */
export function Ghost({ h, style }: { h: number; style?: CSSProperties }): JSX.Element {
  return <div className="ak-ghost" style={{ height: h, ...style }} aria-hidden="true" />;
}

export const CHANNELS: readonly Series[] = [
  { id: "email", label: "Emails", tone: "ak-c-email" },
  { id: "calls", label: "Calls", tone: "ak-c-calls" },
  { id: "whatsapp", label: "WhatsApp", tone: "ak-c-whatsapp" },
];
