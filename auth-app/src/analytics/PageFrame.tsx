import { ArrowClockwise, ArrowLeft, Flask, Info } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Thresholds } from "../api/analytics";
import { useScrollMemory } from "../sectionMemory";
import { Dialog } from "../ui";
import { Btn } from "./Btn";
import { asOfText } from "./format";
import { howCounted, rules, type TermId } from "./terms";
import { CAN_SAMPLE, SAMPLE, setSample } from "./useAnalyticsRead";
import "./analytics-section.css";

/**
 * The frame of every Analytics page (plan 5.1): the back button (detail pages), the title, the one plain line built
 * from the figures, the page's own buttons at the right, then the sticky filter bar, the body in named sections with
 * "On this page" at the right from 1440 wide, and at the foot "How this is counted" (from the glossary) with "As of"
 * and Refresh once the figures are older than five minutes.
 *
 * `at=<section>` in the address scrolls to that section once, then is taken out (a history replace), so "Worth a look"
 * and a figure that opens a block land where they point.
 */

export type FrameSection = { id: string; label: string };

export function PageFrame({ title, back, lead, summary, under, actions, bar, sections, terms, thresholds, readAt, onRefresh, busy, jump, onJumped, scrollKey, ready, children, className }: {
  title: string;
  back?: { href: string; label: string } | null;
  /** Before the title: a person's initials. */
  lead?: ReactNode;
  summary?: string;
  /** A second muted line ("Meera sees this same page as My work."). */
  under?: ReactNode;
  actions?: ReactNode;
  bar: ReactNode;
  sections?: readonly FrameSection[];
  terms: readonly TermId[];
  thresholds?: Thresholds | null;
  /** When the figures on screen were read (epoch ms). */
  readAt?: number | null;
  onRefresh?: () => void;
  busy?: boolean;
  /** The section the address asks to land on (`at`). */
  jump?: string;
  onJumped?: () => void;
  /** Where the scroll is remembered: the route and its query. */
  scrollKey: string;
  /** The body is drawn (the scroll can be put back, the jump can land). */
  ready: boolean;
  children: ReactNode;
  className?: string;
}): JSX.Element {
  const [how, setHow] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useScrollMemory(`analytics:${scrollKey}`, ready, !jump);
  useJump(jump, ready, onJumped);
  /* "As of" is checked once a minute, not on every frame. */
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const asOf = asOfText(readAt ?? null, now);
  const current = useCurrentSection(sections ?? [], ready);
  const list = howCounted(terms, thresholds ?? null);

  return (
    <div className={`con-page an-page ax${className ? ` ${className}` : ""}`} aria-busy={busy || undefined}>
      <header className="ax-head">
        <div className="ax-head-main">
          {back && <Btn icon={ArrowLeft} href={back.href} className="ax-back">{back.label}</Btn>}
          <div className="ax-head-title">
            {lead}
            <h1 className="con-h1 ax-title">{title}</h1>
          </div>
          {summary && <p className="ax-sum">{summary}</p>}
          {SAMPLE && <p className="ax-sample">Sample data, made up for testing. Not your workspace.</p>}
          {under && <p className="ax-under">{under}</p>}
        </div>
        {actions && <div className="ax-head-act">{actions}</div>}
      </header>
      {bar}
      <div className={`ax-layout${sections && sections.length > 1 ? " has-toc" : ""}`}>
        <div className={`ax-body${busy ? " is-busy" : ""}`}>{children}</div>
        {sections && sections.length > 1 && (
          <nav className="ax-toc" aria-label="On this page">
            <p>On this page</p>
            <ul>
              {sections.map((s) => (
                <li key={s.id}>
                  <button type="button" className={current === s.id ? "is-on" : undefined} aria-current={current === s.id ? "true" : undefined} onClick={() => scrollToSection(s.id)}>
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      <footer className="ax-foot">
        <Btn icon={Info} quiet onClick={() => setHow(true)}>How this is counted</Btn>
        {asOf && <span className="ax-asof">{asOf}</span>}
        {asOf && onRefresh && <Btn icon={ArrowClockwise} quiet onClick={onRefresh}>Refresh</Btn>}
        {CAN_SAMPLE && <Btn icon={Flask} quiet className="ax-sample-btn" onClick={() => setSample(!SAMPLE)}>{SAMPLE ? "Show real data" : "Fill with sample data"}</Btn>}
      </footer>
      <Dialog open={how} onClose={() => setHow(false)} label="How this is counted" size="md">
        <div className="ax-how">
          <h2>How this is counted</h2>
          <ul className="ax-how-rules">{rules(thresholds ?? undefined).map((r) => <li key={r}>{r}</li>)}</ul>
          <dl>
            {list.map((t) => (
              <div key={t.id}>
                <dt>{t.label}</dt>
                <dd>{t.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Dialog>
    </div>
  );
}

/** The id a page section has in the document, for `at=` and "On this page". */
export const sectionDomId = (id: string): string => `ax-${id}`;

function scrollToSection(id: string): void {
  const el = document.getElementById(sectionDomId(id));
  if (!el) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

/** Lands once on `at`, after the body is drawn, then says so (the page takes `at` out of the address). */
function useJump(at: string | undefined, ready: boolean, onJumped?: () => void): void {
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!at || !ready || done.current === at) return;
    done.current = at;
    const id = window.requestAnimationFrame(() => {
      scrollToSection(at);
      onJumped?.();
    });
    return () => window.cancelAnimationFrame(id);
  }, [at, ready, onJumped]);
}

/** The section in view, for "On this page": an IntersectionObserver, never a read in a scroll handler. */
function useCurrentSection(sections: readonly FrameSection[], ready: boolean): string | null {
  const [current, setCurrent] = useState<string | null>(sections[0]?.id ?? null);
  const ids = sections.map((s) => s.id).join(",");
  useEffect(() => {
    if (!ready || typeof IntersectionObserver === "undefined" || !ids) return;
    const seen = new Map<string, boolean>();
    const obs = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target.id.replace(/^ax-/, ""), e.isIntersecting);
      const first = ids.split(",").find((id) => seen.get(id));
      if (first) setCurrent(first);
    }, { rootMargin: "-120px 0px -55% 0px" });
    for (const id of ids.split(",")) {
      const el = document.getElementById(sectionDomId(id));
      if (el) obs.observe(el);
    }
    return () => obs.disconnect();
  }, [ids, ready]);
  return current;
}

/** A named section of a page: a heading and a hairline rule, not a box (plan 12.1). */
export function Section({ id, title, action, children, className }: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <section id={sectionDomId(id)} className={`ax-sec${className ? ` ${className}` : ""}`} aria-labelledby={`${sectionDomId(id)}-h`}>
      <header className="ax-sec-h">
        <h2 id={`${sectionDomId(id)}-h`}>{title}</h2>
        {action && <div className="ax-sec-act">{action}</div>}
      </header>
      {children}
    </section>
  );
}
