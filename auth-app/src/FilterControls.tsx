import { Check, Plus, X } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Control, Value } from "./filters";

/**
 * The five filter controls (chips, tags, range, segment, toggle), shared by the filters dialog (a campaign not made yet) and the
 * filter panel beside a campaign's chat. `fd-` classes, styled in composer.css.
 */
export function ControlView({ c, id, value, onChange, label, typedHints, boxes, lookup }: { c: Control; id: string; value?: Value | undefined; onChange: (v: Value) => void; label: string; typedHints?: boolean; boxes?: boolean; lookup?: Lookup | undefined }) {
  if (c.kind === "chips") return <Chips options={c.options} value={(value as string[]) ?? []} onChange={onChange} label={label} />;
  if (c.kind === "tags") return <Tags id={id} suggestions={c.suggestions} placeholder={c.placeholder} value={(value as string[]) ?? []} onChange={onChange} label={label} typedHints={typedHints} lookup={lookup} />;
  if (c.kind === "range" && boxes) return <RangeBoxes c={c} id={id} value={(value as [number, number]) ?? [c.min, c.max]} onChange={onChange} label={label} />;
  if (c.kind === "range") return <Range c={c} value={(value as [number, number]) ?? [c.min, c.max]} onChange={onChange} label={label} />;
  if (c.kind === "segment") return <Segment options={c.options} value={(value as string) ?? c.options[0]!} onChange={onChange} label={label} />;
  return <Toggle id={id} hint={c.hint} value={value === true} onChange={onChange} label={label} />;
}

/* ── controls ────────────────────────────────────────────────────────────── */

function Chips({ options, value, onChange, label }: { options: readonly string[]; value: readonly string[]; onChange: (v: Value) => void; label: string }) {
  return (
    <div className="fd-chips" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button key={o} type="button" className={`fd-chip${on ? " is-on" : ""}`} aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}>
            {on && <Check size={11} weight="bold" aria-hidden="true" />}{o}
          </button>
        );
      })}
    </div>
  );
}

/**
 * `typedHints`: suggestions only once something is typed. The catalogue's lists are general (backend titles, common skills), so in the
 * panel beside a campaign they would offer a mobile role "Backend Engineer"; typed, they complete what the person means.
 */
/** Values the source holds that start with what is typed (a job title, a city, a company): asked as the person types. */
export type Lookup = (query: string, signal: AbortSignal) => Promise<readonly string[]>;

function Tags({ id, suggestions, placeholder, value, onChange, label, typedHints, lookup }: { id: string; suggestions: readonly string[]; placeholder: string; value: readonly string[]; onChange: (v: Value) => void; label: string; typedHints?: boolean | undefined; lookup?: Lookup | undefined }) {
  const [text, setText] = useState("");
  const [live, setLive] = useState<{ q: string; values: readonly string[] } | null>(null);
  const [asking, setAsking] = useState(false);
  const add = (t: string) => {
    const v = t.trim();
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v]);
    setText("");
  };
  const q = text.trim().toLowerCase();
  /* The source's own values for what is typed, 220ms after the last key; a newer key cancels the older ask. */
  useEffect(() => {
    if (!lookup || q.length < 2) { setLive(null); setAsking(false); return undefined; }
    const ctl = new AbortController();
    setAsking(true);
    const t = window.setTimeout(() => {
      lookup(q, ctl.signal).then(
        (values) => { if (!ctl.signal.aborted) { setLive({ q, values }); setAsking(false); } },
        () => { if (!ctl.signal.aborted) { setLive({ q, values: [] }); setAsking(false); } },
      );
    }, 220);
    return () => { ctl.abort(); window.clearTimeout(t); };
  }, [q, lookup]);
  const taken = new Set(value.map((x) => x.toLowerCase()));
  const local = typedHints && !q ? [] : suggestions.filter((s) => !taken.has(s.toLowerCase()) && (!q || s.toLowerCase().includes(q)));
  const fromSource = live && live.q === q ? live.values.filter((s) => !taken.has(s.toLowerCase())) : [];
  const seen = new Set<string>();
  const offered = [...fromSource, ...local].filter((s) => { const k = s.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, q ? 8 : 6);
  return (
    <div className="fd-tags">
      <div className="fd-tag-box">
        {value.map((t) => (
          <span key={t} className="fd-tag">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}><X size={10} weight="bold" /></button>
          </span>
        ))}
        <input
          id={`fd-${id}`}
          aria-label={label}
          value={text}
          placeholder={value.length ? "" : placeholder}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(offered[0] && q ? offered[0] : text); }
            if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
          }}
        />
      </div>
      {(offered.length > 0 || (asking && q.length >= 2)) && (
        <div className="fd-suggest" aria-live="polite">
          {offered.map((s) => (
            <button key={s} type="button" className="fd-sugg" onClick={() => add(s)}><Plus size={10} weight="bold" aria-hidden="true" />{s}</button>
          ))}
          {asking && offered.length === 0 && <span className="fd-sugg-wait">Looking…</span>}
        </div>
      )}
    </div>
  );
}

function Range({ c, value, onChange, label }: { c: Extract<Control, { kind: "range" }>; value: readonly [number, number]; onChange: (v: Value) => void; label: string }) {
  const [a, b] = value;
  const pct = (x: number) => ((x - c.min) / (c.max - c.min)) * 100;
  const fmt = (x: number, top: boolean) => `${x}${top && c.plus && x === c.max ? "+" : ""}${c.unit ? ` ${c.unit}` : ""}`;
  const any = a === c.min && b === c.max;
  return (
    <div className="fd-range">
      <span className={`fd-range-v${any ? " is-any" : ""}`}>{any ? "Any" : `${fmt(a, false)} – ${fmt(b, true)}`}</span>
      <div className="fd-range-track" style={{ ["--a" as string]: `${pct(a)}%`, ["--b" as string]: `${pct(b)}%` }}>
        <input type="range" min={c.min} max={c.max} step={c.step} value={a} aria-label={`${label} minimum`}
          onChange={(e) => onChange([Math.min(Number(e.target.value), b), b])} />
        <input type="range" min={c.min} max={c.max} step={c.step} value={b} aria-label={`${label} maximum`}
          onChange={(e) => onChange([a, Math.max(Number(e.target.value), a)])} />
      </div>
    </div>
  );
}

/**
 * A range as two boxes, "From 4 yrs" and "To 10 yrs" (the filter panel). An empty box is open on that side: "To" empty is "any",
 * shown as its placeholder ("25+"). What is typed is kept as typed until the box is left, then held inside the range and in order.
 */
function RangeBoxes({ c, id, value, onChange, label }: { c: Extract<Control, { kind: "range" }>; id: string; value: readonly [number, number]; onChange: (v: Value) => void; label: string }) {
  const [a, b] = value;
  const shown = (x: number, open: number) => (x === open ? "" : String(x));
  const [from, setFrom] = useState(shown(a, c.min));
  const [to, setTo] = useState(shown(b, c.max));
  useEffect(() => { setFrom(shown(a, c.min)); setTo(shown(b, c.max)); }, [a, b, c.min, c.max]);
  const num = (t: string, open: number) => {
    const n = Number(t.trim());
    return t.trim() === "" || !Number.isFinite(n) ? open : Math.min(c.max, Math.max(c.min, Math.round(n / c.step) * c.step));
  };
  const commit = (f: string, t: string) => {
    let lo = num(f, c.min);
    let hi = num(t, c.max);
    if (lo > hi) [lo, hi] = [hi, lo];
    if (lo !== a || hi !== b) onChange([lo, hi]);
    else { setFrom(shown(a, c.min)); setTo(shown(b, c.max)); }
  };
  const unit = c.unit ? <span className="fd-box-u">{c.unit}</span> : null;
  return (
    <div className="fd-boxes" role="group" aria-label={label}>
      <label className="fd-box" htmlFor={`fd-${id}-from`}>
        <span className="fd-box-l">From</span>
        <span className="fd-box-f">
          <input id={`fd-${id}-from`} inputMode="numeric" value={from} placeholder={String(c.min)} aria-label={`${label} from`}
            onChange={(e) => setFrom(e.target.value.replace(/[^0-9]/g, ""))}
            onBlur={() => commit(from, to)}
            onKeyDown={(e) => { if (e.key === "Enter") commit(from, to); }} />
          {unit}
        </span>
      </label>
      <span className="fd-box-dash" aria-hidden="true">–</span>
      <label className="fd-box" htmlFor={`fd-${id}-to`}>
        <span className="fd-box-l">To</span>
        <span className="fd-box-f">
          <input id={`fd-${id}-to`} inputMode="numeric" value={to} placeholder={c.plus ? `${c.max}+` : String(c.max)} aria-label={`${label} to`}
            onChange={(e) => setTo(e.target.value.replace(/[^0-9]/g, ""))}
            onBlur={() => commit(from, to)}
            onKeyDown={(e) => { if (e.key === "Enter") commit(from, to); }} />
          {unit}
        </span>
      </label>
    </div>
  );
}

function Segment({ options, value, onChange, label }: { options: readonly string[]; value: string; onChange: (v: Value) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-v="${CSS.escape(value)}"]`);
    if (el) setPill({ x: el.offsetLeft, w: el.offsetWidth });
  }, [value]);
  return (
    <div className="fd-seg" role="radiogroup" aria-label={label} ref={ref}>
      {pill && <span className="fd-seg-pill" style={{ transform: `translateX(${pill.x}px)`, width: pill.w }} aria-hidden="true" />}
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={o === value} data-v={o} className={`fd-seg-o${o === value ? " is-on" : ""}`} onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}

function Toggle({ id, hint, value, onChange, label }: { id: string; hint: string; value: boolean; onChange: (v: Value) => void; label: string }) {
  return (
    <label className="fd-toggle">
      <input type="checkbox" id={`fd-${id}`} checked={value} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="fd-switch" aria-hidden="true" />
      <span className="fd-toggle-h">{hint}</span>
    </label>
  );
}
