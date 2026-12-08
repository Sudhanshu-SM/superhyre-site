import { Minus, Plus } from "@phosphor-icons/react";
import "./autoControls.css";

/**
 * The few controls automated search is set with (AutoSearchPanel.tsx and the chat list's top, RailDaily.tsx): a switch, a number you
 * step, a choice of two or three, and a meter. Real controls with real states, so a setting is changed by pressing, not by typing into
 * a sentence.
 */

export function Switch({ on, onChange, label, disabled = false }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      className={`ac-switch${on ? " is-on" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!on);
      }}
    >
      <span aria-hidden="true" />
    </button>
  );
}

export function Stepper({ value, range, step = 1, label, onChange, disabled = false }: {
  value: number;
  range: readonly [number, number];
  step?: number;
  label: string;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  const [lo, hi] = range;
  const set = (n: number) => onChange(Math.min(hi, Math.max(lo, n)));
  return (
    <span className="ac-step" role="group" aria-label={label}>
      <button type="button" aria-label={`Fewer: ${label}`} disabled={disabled || value <= lo} onClick={() => set(value - step)}>
        <Minus size={12} weight="bold" aria-hidden="true" />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={`More: ${label}`} disabled={disabled || value >= hi} onClick={() => set(value + step)}>
        <Plus size={12} weight="bold" aria-hidden="true" />
      </button>
    </span>
  );
}

export function Segmented<T extends string>({ value, options, label, onChange, disabled = false }: {
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  label: string;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <span className="ac-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, words]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} disabled={disabled} className={value === v ? "is-on" : undefined} onClick={() => onChange(v)}>
          {words}
        </button>
      ))}
    </span>
  );
}

/** How far along: a filled bar, or a moving one while the amount is not known yet. */
export function Meter({ part, of, label, busy = false }: { part: number; of: number; label: string; busy?: boolean }) {
  const share = of > 0 ? Math.min(1, part / of) : 0;
  return (
    <span
      className={`ac-meter${busy ? " is-busy" : ""}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={busy ? undefined : of}
      aria-valuenow={busy ? undefined : part}
    >
      <span style={busy ? undefined : { width: `${share * 100}%` }} />
    </span>
  );
}
