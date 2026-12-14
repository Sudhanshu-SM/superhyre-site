import { ArrowRight } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Btn } from "../Btn";

/* ── Figures ─────────────────────────────────────────────────────────────────
   The figure row of a page (plan 12.1, 12.2): not boxed, on the page as text. A label (13, medium, --ink-2) above the
   figure (28; 36 with `big`, for what the page is for), then up to two notes; a rise in a good thing in sage, a fall
   plain. A figure with records behind it opens them: then the whole figure is a button. */

export type Figure = {
  id: string;
  label: string;
  value: string;
  /** "of 8 planned", "2 waiting more than a week". */
  note?: string | null;
  /** The change against the period before ("2 more"). */
  change?: string | null;
  /** The change is a rise in a good thing: written in sage. */
  rise?: boolean;
  /** The value is words, not a number ("not connected yet"): smaller and muted. */
  words?: boolean;
  onOpen?: () => void;
  href?: string;
};

export function Figures({ items, big = false, label = "Figures", className }: { items: readonly Figure[]; big?: boolean; label?: string; className?: string }): JSX.Element {
  return (
    <dl className={`axc-figs${big ? " is-big" : ""}${className ? ` ${className}` : ""}`} aria-label={label} style={{ "--axc-n": items.length } as React.CSSProperties}>
      {items.map((f) => {
        const body = (
          <>
            <dt>{f.label}</dt>
            <dd className={`axc-fig-v${f.words ? " is-words" : ""}`}>{f.value}</dd>
            {f.note && <dd className="axc-fig-note">{f.note}</dd>}
            {f.change && <dd className={`axc-fig-note${f.rise ? " is-rise" : ""}`}>{f.change}</dd>}
          </>
        );
        if (f.href) return <a key={f.id} className="axc-fig is-open" href={f.href}>{body}</a>;
        if (f.onOpen) return <div key={f.id} className="axc-fig is-open" role="button" tabIndex={0} onClick={f.onOpen} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); f.onOpen?.(); } }}>{body}</div>;
        return <div key={f.id} className="axc-fig">{body}</div>;
      })}
    </dl>
  );
}

/* ── Takeaway ────────────────────────────────────────────────────────────────
   The one line above a chart or figure that says what it shows, written from the data ("Calls are answered most"), so a
   recruiter has the answer without reading the chart. */

export function Takeaway({ children }: { children: ReactNode }): JSX.Element | null {
  if (children === null || children === undefined || children === "") return null;
  return <p className="axc-take">{children}</p>;
}

/* ── Sentences ───────────────────────────────────────────────────────────────
   Plain sentences, each ending in a small bordered button (Health, Could use a hand, Good news, Worth a look). */

export type Sentence = {
  id: string;
  text: ReactNode;
  action?: { label: string; href?: string; onClick?: () => void; aria?: string } | null;
};

export function Sentences({ items, label, empty, className }: { items: readonly Sentence[]; label: string; empty?: string | null; className?: string }): JSX.Element | null {
  if (items.length === 0) return empty ? <p className="axc-sent-none">{empty}</p> : null;
  return (
    <ul className={`axc-sents${className ? ` ${className}` : ""}`} aria-label={label}>
      {items.map((s) => (
        <li key={s.id}>
          <span className="axc-sent-t">{s.text}</span>
          {s.action && (
            <Btn
              icon={ArrowRight}
              trail
              quiet
              {...(s.action.href ? { href: s.action.href } : {})}
              {...(s.action.onClick ? { onClick: s.action.onClick } : {})}
              {...(s.action.aria ? { label: s.action.aria } : {})}
            >
              {s.action.label}
            </Btn>
          )}
        </li>
      ))}
    </ul>
  );
}
