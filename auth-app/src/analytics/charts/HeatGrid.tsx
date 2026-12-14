import { fmt } from "../../analyticsView";
import { tipOf } from "./Tip";

/**
 * HeatGrid: when people pick up, weekday by hour. Only drawn with enough calls behind it (the page says so otherwise).
 * Every row is named (Mon to Sun) and every other hour is written over its column; one hue in three steps, said in words
 * in the legend (quiet, busy, busiest); a slot with fewer than 5 calls is an empty outline, too few to say anything. The
 * best slot is called out in a sentence above it (`heatTakeaway`), so nobody has to read the grid to get the answer.
 */

export type HeatCell = { dow: number; hour: number; n: number; of: number };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const DAY_LONG: Readonly<Record<number, string>> = { 0: "Sundays", 1: "Mondays", 2: "Tuesdays", 3: "Wednesdays", 4: "Thursdays", 5: "Fridays", 6: "Saturdays" };
/** Monday first; the wire's `dow` is 0 = Sunday. */
const ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
/** Three steps of the one blue, mixed with the card: quiet, busy, busiest. */
export const HEAT_STEPS = [22, 55, 100] as const;
export const HEAT_WORDS = ["quiet", "busy", "busiest"] as const;

/** The step (0 to 2) of a share among the shares of the cells with enough behind them: the bottom, middle or top third. */
export function heatStep(share: number, all: readonly number[]): number {
  if (all.length === 0) return 0;
  const below = all.filter((v) => v < share).length;
  return Math.min(2, Math.floor((below / all.length) * 3));
}

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

/**
 * "Most people pick up on Thursdays, 15:00 to 16:00." The weekday and the hour with the highest share answered, each over
 * the slots with enough calls; null when no slot has enough.
 */
export function heatTakeaway(cells: readonly HeatCell[], min = 5): string | null {
  const ok = cells.filter((c) => c.of >= min);
  if (ok.length === 0) return null;
  const best = (key: (c: HeatCell) => number) => {
    const by = new Map<number, { n: number; of: number }>();
    for (const c of ok) {
      const k = key(c);
      const v = by.get(k) ?? { n: 0, of: 0 };
      by.set(k, { n: v.n + c.n, of: v.of + c.of });
    }
    return [...by].sort((a, b) => b[1].n / b[1].of - a[1].n / a[1].of || a[0] - b[0])[0]![0];
  };
  const day = best((c) => c.dow);
  const hour = best((c) => c.hour);
  return `Most people pick up on ${DAY_LONG[day]}, ${hh(hour)} to ${hh(hour + 1)}.`;
}

export function HeatGrid({ cells, label, min = 5, from = 8, to = 20 }: {
  cells: readonly HeatCell[];
  label: string;
  min?: number;
  /** The hours drawn (inclusive); widened to take in any hour with calls. */
  from?: number;
  to?: number;
}): JSX.Element {
  const busy = cells.filter((c) => c.of > 0);
  const lo = Math.min(from, ...busy.map((c) => c.hour));
  const hi = Math.max(to, ...busy.map((c) => c.hour));
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const at = new Map(cells.map((c) => [`${c.dow}:${c.hour}`, c]));
  const shares = cells.filter((c) => c.of >= min).map((c) => c.n / c.of);
  return (
    <div className="axc-heat">
      <div className="axc-heat-grid" role="img" aria-label={label} style={{ gridTemplateColumns: `2.75rem repeat(${hours.length}, 28px)` }}>
        <span />
        {hours.map((h) => <span key={h} className="axc-heat-h">{h % 2 === 0 ? String(h).padStart(2, "0") : ""}</span>)}
        {ORDER.map((dow, row) => (
          <Row key={dow} day={DAYS[row]!} dow={dow} hours={hours} at={at} min={min} shares={shares} />
        ))}
      </div>
      <p className="axc-heat-legend">
        <span>Hour of the day.</span>
        {HEAT_WORDS.map((w, i) => (
          <span key={w}><i className="axc-heat-c" style={{ "--axc-k": `${HEAT_STEPS[i]}%` } as React.CSSProperties} aria-hidden="true" />{w}</span>
        ))}
        <span><i className="axc-heat-c is-few" aria-hidden="true" />fewer than {min} calls</span>
      </p>
    </div>
  );
}

function Row({ day, dow, hours, at, min, shares }: {
  day: string; dow: number; hours: readonly number[]; at: Map<string, HeatCell>; min: number; shares: readonly number[];
}) {
  return (
    <>
      <span className="axc-heat-d">{day}</span>
      {hours.map((h) => {
        const c = at.get(`${dow}:${h}`);
        if (!c || c.of < min) {
          return <i key={h} className="axc-heat-c is-few" {...(c && c.of > 0 ? { tabIndex: 0, ...tipOf(`${fmt(c.n)} of ${fmt(c.of)}`, `calls picked up · ${day} ${hh(h)} · too few to say`) } : {})} />;
        }
        const step = heatStep(c.n / c.of, shares);
        return (
          <i
            key={h}
            className="axc-heat-c"
            style={{ "--axc-k": `${HEAT_STEPS[step]}%` } as React.CSSProperties}
            tabIndex={0}
            {...tipOf(`${fmt(c.n)} of ${fmt(c.of)}`, `calls picked up · ${day} ${hh(h)} · ${HEAT_WORDS[step]}`)}
          />
        );
      })}
    </>
  );
}
