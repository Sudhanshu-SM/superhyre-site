import { fmt } from "../../analyticsView";
import { tipOf } from "./Tip";

/* ── BulletRow ───────────────────────────────────────────────────────────────
   A bar, a tick and a value (plan 12.4): "time in each stage" with the period before as the tick. Bar 8 px in the data
   colour, the tick 1.5 × 16 px in --ink-2, the value at the right in text. All rows share one scale. */

export type Bullet = { id: string; label: string; value: number | null; tick?: number | null; text: string; tickText?: string | null };

export function BulletRow({ rows, label, max }: { rows: readonly Bullet[]; label: string; max?: number }): JSX.Element {
  const top = Math.max(1, max ?? 0, ...rows.map((r) => Math.max(r.value ?? 0, r.tick ?? 0)));
  return (
    <ul className="axc-bullets" aria-label={label}>
      {rows.map((r) => (
        <li key={r.id} tabIndex={0} {...tipOf(r.text, [r.label, r.tickText].filter(Boolean).join(" · "))}>
          <span className="axc-bullet-l an-cut">{r.label}</span>
          <span className="axc-bullet-track" aria-hidden="true">
            {r.value !== null && r.value > 0 && <i className="axc-bullet-bar" style={{ transform: `scaleX(${Math.max(0.02, r.value / top)})` }} />}
            {r.tick !== null && r.tick !== undefined && <i className="axc-bullet-tick" style={{ left: `${Math.min(100, (r.tick / top) * 100)}%` }} />}
          </span>
          <span className="axc-bullet-n">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

/* ── Meter ───────────────────────────────────────────────────────────────────
   Hired of target: one segment per opening up to 8, a continuous bar above; always followed by "3 of 5". Hired is the
   accent (the one thing orange means); the rest is the blue track. */

export function Meter({ n, of, label, words = true }: { n: number; of: number | null; label: string; words?: boolean }): JSX.Element {
  if (!of || of <= 0) return <span className="axc-meter-none">{fmt(n)} hired, no target</span>;
  const text = `${fmt(n)} of ${fmt(of)}`;
  const filled = Math.min(n, of);
  return (
    <span className="axc-meter" role="img" aria-label={`${label}: ${text}`}>
      {of <= 8 ? (
        <span className="axc-meter-segs" aria-hidden="true">
          {Array.from({ length: of }, (_, i) => <i key={i} className={i < filled ? "is-on" : undefined} />)}
        </span>
      ) : (
        <span className="axc-meter-bar" aria-hidden="true"><i style={{ transform: `scaleX(${filled / of})` }} /></span>
      )}
      {words && <span className="axc-meter-n">{text}</span>}
    </span>
  );
}

/* ── SplitBar ────────────────────────────────────────────────────────────────
   One whole in parts: a thin 6 px bar with 2 px gaps and no text on it; the counts are written beside or under it.
   `ramp` is one hue in ordered steps (sources, fit); `stages` is the console's stage colours for the three stages in
   progress (shortlisted, outreach, interviewing). */

export type SplitPart = { id: string; label: string; n: number };

const RAMP = [100, 70, 45, 25] as const;

export function SplitBar({ parts, label, mode = "ramp", legend = true, still = false }: {
  parts: readonly SplitPart[];
  label: string;
  mode?: "ramp" | "stages";
  /** The counts as one line of text under the bar. */
  legend?: boolean;
  /** Inside something that opens as a whole: no tooltips, no keyboard stops. */
  still?: boolean;
}): JSX.Element {
  const total = parts.reduce((s, p) => s + p.n, 0);
  const shown = parts.filter((p) => p.n > 0);
  const words = parts.map((p) => `${p.label} ${fmt(p.n)}`).join(" · ");
  return (
    <div className={`axc-split is-${mode}`}>
      <span className="axc-split-bar" role="img" aria-label={`${label}: ${words}`}>
        {shown.map((p) => (
          <i
            key={p.id}
            data-part={p.id}
            style={{
              flexGrow: p.n,
              ...(mode === "ramp" ? { "--axc-k": `${RAMP[Math.min(RAMP.length - 1, parts.indexOf(p))]}%` } : {}),
            } as React.CSSProperties}
            {...(still ? {} : { tabIndex: 0, ...tipOf(fmt(p.n), `${p.label}${total > 0 ? ` · ${Math.round((p.n / total) * 100)}% of ${fmt(total)}` : ""}`) })}
          />
        ))}
      </span>
      {legend && (
        <p className="axc-split-legend">
          {parts.map((p, i) => (
            <span key={p.id}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <span className="axc-split-key" data-part={p.id} style={mode === "ramp" ? ({ "--axc-k": `${RAMP[Math.min(RAMP.length - 1, i)]}%` } as React.CSSProperties) : undefined} aria-hidden="true" />
              {p.label} {fmt(p.n)}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
