import { memo, type CSSProperties } from "react";
import { fmt } from "../../analyticsView";
import { shortDay } from "../../analyticsFilters";
import { tipOf } from "./Tip";

/**
 * Columns: one series over time (plan 12.4). Columns at most 20 px wide with a 2 px gap, 4 px round at the top, grown
 * from one baseline. Optional:
 *   `part`     a second count drawn full strength inside a tinted column (answered of sent, shortlisted of found)
 *   `before`   the same bucket of the period before, as a thin line across the column
 *   `partial`  the bucket that is not over yet, at 55% strength with "so far" in its tooltip
 * A main chart (220 px) has an axis of 4 to 6 dates; small multiples have none. Lengths move in 200 ms on a filter
 * change (transform only), and jump with reduced motion.
 *
 * ColumnRows: small multiples, N `Columns` in rows on one shared time axis, each with its label and total; each row
 * shares one vertical scale (the tallest bucket of any row) unless `shared` is false; keep it to about six rows.
 */

export type Hue = "blue" | "amber" | "violet" | "accent" | "slate";

export type Col = {
  /** The bucket's start (YYYY-MM-DD). */
  start: string;
  value: number;
  part?: number | null;
  before?: number | null;
  partial?: boolean;
};

export type ColumnsProps = {
  cols: readonly Col[];
  /** One sentence for a screen reader, built from the same figures as the summary. */
  label: string;
  /** The noun of the tooltip after the value: "emails sent". */
  noun: string;
  /** The noun of the part: "answered". */
  partNoun?: string;
  hue?: Hue;
  height?: number;
  /** The top of the scale (a shared scale across rows); else the tallest bucket. */
  max?: number;
  grain?: "day" | "week";
  /** Dates under the columns (a main chart). */
  axis?: boolean;
  /** Draws the period before (lines across the columns). */
  showBefore?: boolean;
  /** A picture inside something that opens as a whole (a hub section): no tooltips, no stops for the keyboard. */
  still?: boolean;
};

const bucketWords = (start: string, grain: "day" | "week"): string => (grain === "week" ? `week of ${shortDay(start)}` : shortDay(start));

/** Up to `n` evenly spaced indexes, always the first and the last. */
export function axisTicks(len: number, n = 5): number[] {
  if (len <= 0) return [];
  if (len <= n) return Array.from({ length: len }, (_, i) => i);
  const out = new Set<number>();
  for (let i = 0; i < n; i++) out.add(Math.round((i * (len - 1)) / (n - 1)));
  return [...out];
}

export const Columns = memo(function Columns({
  cols, label, noun, partNoun, hue = "blue", height = 120, max, grain = "week", axis = false, showBefore = false, still = false,
}: ColumnsProps): JSX.Element {
  const top = Math.max(1, max ?? 0, ...cols.map((c) => Math.max(c.value, showBefore ? c.before ?? 0 : 0)));
  const ticks = axis ? new Set(axisTicks(cols.length)) : null;
  return (
    <figure className={`axc-cols is-${hue}${showBefore ? " is-before" : ""}`} style={{ "--axc-h": `${height}px` } as CSSProperties}>
      <div className="axc-cols-plot" role="img" aria-label={label}>
        {cols.map((c, i) => {
          const k = c.value / top;
          const words = [
            c.part !== null && c.part !== undefined && partNoun ? `${fmt(c.part)} ${partNoun}` : null,
            bucketWords(c.start, grain),
            c.partial ? "so far" : null,
            showBefore && c.before !== null && c.before !== undefined ? `${fmt(c.before)} the same ${grain} before` : null,
          ].filter(Boolean).join(" · ");
          return (
            <span key={c.start} className={`axc-col${c.partial ? " is-partial" : ""}`} {...(still ? {} : { tabIndex: 0, ...tipOf(fmt(c.value), `${noun} · ${words}`) })}>
              <i className="axc-col-bar" style={{ transform: `scaleY(${c.value > 0 ? Math.max(0.02, k) : 0})` }}>
                {c.part !== null && c.part !== undefined && c.value > 0 && (
                  <i className="axc-col-part" style={{ transform: `scaleY(${Math.min(1, c.part / c.value)})` }} />
                )}
              </i>
              {showBefore && c.before !== null && c.before !== undefined && (
                <i className="axc-col-before" style={{ bottom: `${Math.min(100, (c.before / top) * 100)}%`, transitionDelay: `${Math.round((i / Math.max(1, cols.length)) * 240)}ms` }} />
              )}
            </span>
          );
        })}
      </div>
      {ticks && (
        <div className="axc-cols-axis" aria-hidden="true">
          {cols.map((c, i) => <span key={c.start}>{ticks.has(i) ? shortDay(c.start) : ""}</span>)}
        </div>
      )}
    </figure>
  );
});

export type ColumnRow = { id: string; label: string; cols: readonly Col[]; total: string; noun: string; hue?: Hue; partNoun?: string; note?: string | null };

export function ColumnRows({ rows, label, height = 40, shared = true, grain = "week", showBefore = false, axis = true, still = false }: {
  rows: readonly ColumnRow[];
  label: string;
  /** 120 for a person's week by week; word-sized (32 to 40) for the channel rows. */
  height?: number;
  shared?: boolean;
  grain?: "day" | "week";
  showBefore?: boolean;
  axis?: boolean;
  still?: boolean;
}): JSX.Element {
  const max = shared ? Math.max(1, ...rows.flatMap((r) => r.cols.map((c) => Math.max(c.value, showBefore ? c.before ?? 0 : 0)))) : undefined;
  const first = rows[0];
  return (
    <div className="axc-colrows" role="group" aria-label={label}>
      {rows.map((r) => (
        <div key={r.id} className="axc-colrow">
          <span className="axc-colrow-l">
            <span className="an-cut">{r.label}</span>
            {r.note && <span className="axc-colrow-note">{r.note}</span>}
          </span>
          <Columns
            cols={r.cols}
            label={`${r.label}: ${r.total}`}
            noun={r.noun}
            {...(r.partNoun ? { partNoun: r.partNoun } : {})}
            hue={r.hue ?? "blue"}
            height={height}
            {...(max !== undefined ? { max } : {})}
            grain={grain}
            showBefore={showBefore}
            still={still}
          />
          <span className="axc-colrow-n">{r.total}</span>
        </div>
      ))}
      {axis && first && first.cols.length > 1 && (
        <div className="axc-colrow is-axis" aria-hidden="true">
          <span />
          <div className="axc-cols-axis">
            {first.cols.map((c, i) => <span key={c.start}>{axisTicks(first.cols.length, 4).includes(i) ? shortDay(c.start) : ""}</span>)}
          </div>
          <span />
        </div>
      )}
    </div>
  );
}

/** Whether the last bucket of a series is not over yet (its week runs past the period's end). */
export function lastPartial(start: string | undefined, grain: "day" | "week", to: string): boolean {
  if (!start || !to) return false;
  if (grain === "day") return start >= to;
  const d = new Date(`${start.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + 6);
  const end = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return end > to;
}
