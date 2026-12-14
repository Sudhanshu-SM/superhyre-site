import type { ReactNode } from "react";

/* ── StepLine ────────────────────────────────────────────────────────────────
   "From effort to outcome", read at a glance (owner, 14 Dec: simple and intuitive): a short funnel of horizontal bars on
   one baseline, top to bottom, each with its count written at the end and what the step took in words under its name
   ("31% of touches answered", "1 for every 4 answers"). The hired bar is the accent; the rest is the one data blue. A
   step may open something (the matching view of a table): then the row is a whole-row button. */

export type Step = {
  id: string;
  /** The length of the bar. */
  value: number;
  /** The count as written at the end ("118"). */
  n: string;
  label: string;
  /** Under the name: the share or the ratio from the step before, in words. */
  under?: string | null;
  /** Muted, after that: the same in the period before ("before: 1 for every 5"). */
  before?: string | null;
  /** The hired step is the one in the accent. */
  accent?: boolean;
  onOpen?: () => void;
};

export function StepLine({ steps, label, size = "lg" }: { steps: readonly Step[]; label: string; size?: "lg" | "md" }): JSX.Element {
  const top = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol className={`axc-steps is-${size}`} aria-label={label}>
      {steps.map((s) => {
        const body: ReactNode = (
          <>
            <span className="axc-step-l">
              <span className="axc-step-name">{s.label}</span>
              {(s.under || s.before) && (
                <span className="axc-step-u">
                  {s.under}
                  {s.under && s.before ? " · " : ""}
                  {s.before && <span className="axc-step-b">{s.before}</span>}
                </span>
              )}
            </span>
            <span className="axc-step-track" aria-hidden="true">
              {s.value > 0 && <i className={s.accent ? "is-accent" : undefined} style={{ transform: `scaleX(${Math.max(0.02, s.value / top)})` }} />}
            </span>
            <span className="axc-step-n">{s.n}</span>
          </>
        );
        return (
          <li key={s.id}>
            {s.onOpen ? <button type="button" className="axc-step-row" onClick={s.onOpen}>{body}</button> : <div className="axc-step-row is-static">{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}

/* ── MilestoneLine ───────────────────────────────────────────────────────────
   How long things take: dots on a 1.5 px line at their day (plan 12.4). Dots 8 px in the data colour with a ring in the
   card colour; the hire in the accent; "today" an open dot. A milestone with no day yet is listed under the line as
   "not yet". Drawn left to right once, 240 ms, when it first appears. */

export type Milestone = { id: string; label: string; day: number | null; hire?: boolean; text?: string };

export function MilestoneLine({ points, today, label }: { points: readonly Milestone[]; today?: number | null; label: string }): JSX.Element {
  const placed = points.filter((p) => p.day !== null);
  const end = Math.max(1, today ?? 0, ...placed.map((p) => p.day ?? 0));
  const pending = points.filter((p) => p.day === null);
  const words = points.map((p) => `${p.label} ${p.day === null ? "not yet" : `day ${p.day}`}`).join(", ");
  return (
    <figure className="axc-miles" aria-label={`${label}: ${words}`}>
      <div className="axc-miles-line" aria-hidden="true">
        <i className="axc-miles-rule" />
        {placed.map((p) => (
          <span key={p.id} className={`axc-mile${p.hire ? " is-hire" : ""}`} style={{ left: `${((p.day ?? 0) / end) * 100}%` }}>
            <i />
            <b>{p.text ?? `day ${p.day}`}</b>
            <span>{p.label}</span>
          </span>
        ))}
        {today !== null && today !== undefined && (
          <span className="axc-mile is-today" style={{ left: "100%" }}>
            <i />
            <b>today</b>
            <span>day {today}</span>
          </span>
        )}
      </div>
      {pending.length > 0 && <figcaption className="axc-miles-not">Not yet: {pending.map((p) => p.label).join(", ")}.</figcaption>}
    </figure>
  );
}
