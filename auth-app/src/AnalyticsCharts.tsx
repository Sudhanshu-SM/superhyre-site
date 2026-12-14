import { fmt } from "./analyticsView";

/**
 * The one chart the Analytics pages draw: horizontal bars on one start line, so lengths compare. Plain HTML, no
 * chart library. Every bar is a warm neutral; at most one row of a chart is the brand orange (the hired step).
 * The number is written beside every bar and a screen reader reads the list as words, so the bar is only a
 * picture of what the text already says.
 */

export type HBar = {
  id: string;
  label: string;
  /** Length of the bar. */
  value: number;
  /** What is written at the end: the count, or a share. */
  count?: string;
  /** Muted words under the label ("27 waiting longer than usual"). */
  note?: string | null;
  /** A second muted figure beside the count ("39%"). */
  share?: string | null;
  /** The one row that is orange. */
  accent?: boolean;
  title?: string;
  /** The words of its tooltip after the value ("moved to interview"); with one, the row shows it on hover and focus. */
  tip?: string;
};

/**
 * `tone` "blue" draws the bars in the one data colour of the Analytics section (plan 12.3); without it they keep the
 * warm neutral of the page that came first. `hot` is the row the table beside it is pointing at, and `onHot` says which
 * row the pointer is on, so a bar and its table row light together.
 */
export function HBars({ rows, label, max, stack = false, tone, hot, onHot }: {
  rows: readonly HBar[];
  label: string;
  max?: number;
  stack?: boolean;
  tone?: "blue";
  hot?: string | null;
  onHot?: (id: string | null) => void;
}): JSX.Element {
  const top = Math.max(1, max ?? 0, ...rows.map((r) => r.value));
  const cls = `anc-hb${stack ? " is-stack" : ""}${tone === "blue" ? " is-blue" : ""}`;
  return (
    <ul className={cls} aria-label={label} onPointerLeave={onHot ? () => onHot(null) : undefined}>
      {rows.map((r) => (
        <li
          key={r.id}
          title={r.title}
          className={hot === r.id ? "is-hot" : undefined}
          onPointerEnter={onHot ? () => onHot(r.id) : undefined}
          {...(r.tip ? { "data-tip-v": r.count ?? fmt(r.value), "data-tip": r.tip, tabIndex: 0 } : {})}
        >
          <span className="anc-hb-l">
            <span className="an-cut">{r.label}</span>
            {r.note && <span className="anc-hb-note">{r.note}</span>}
          </span>
          <span className="anc-hb-track" aria-hidden="true">
            {r.value > 0 && <i className={r.accent ? "is-accent" : undefined} style={{ width: `${Math.max(1.5, (r.value / top) * 100)}%` }} />}
          </span>
          <span className="anc-hb-n">
            {r.count ?? fmt(r.value)}
            {r.share && <span className="anc-hb-share">{r.share}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
