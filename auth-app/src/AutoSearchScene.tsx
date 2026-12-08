import { useEffect, useRef, useState } from "react";
import "./autoSearchScene.css";

/**
 * Where automated search stands, shown, not written (owner, 8 Dec: "show some different animations fun stuff", "use some fun svg").
 * One small scene drawn in code (a magnifier and three people) that plays differently for each state:
 *
 *   looking    the magnifier glides over the people; each lights up with a sparkle as it passes
 *   waiting    the magnifier dozes beside them, z z z floating up (on, between looks)
 *   ready      three profile cards fan out and bob, a star twinkles: people are waiting for you
 *   paused     all grey and still, a pause mark in the lens
 *   done       a tick draws itself in a badge and confetti pops
 *   off        grey people, nothing moves
 *
 * Transform and opacity only; with reduced motion asked for, it holds still and the shapes still say the state.
 */
export type SceneState = "off" | "looking" | "waiting" | "ready" | "paused" | "done";

const PEOPLE = [12, 28, 44] as const;

function Person({ x, i }: { x: number; i: number }) {
  return (
    <g className="ass-p" data-i={i}>
      <circle cx={x} cy={21} r={4.6} />
      <path d={`M${x - 8} 36 a8 8 0 0 1 16 0 Z`} />
    </g>
  );
}

function Glass({ paused = false }: { paused?: boolean }) {
  return (
    <g className="ass-glass">
      <circle className="ass-lens" cx={0} cy={0} r={9.5} />
      <line className="ass-handle" x1={6.8} y1={6.8} x2={13} y2={13} />
      {paused && (
        <g className="ass-pz">
          <rect x={-3.6} y={-4.5} width={2.6} height={9} rx={1} />
          <rect x={1} y={-4.5} width={2.6} height={9} rx={1} />
        </g>
      )}
    </g>
  );
}

function Card({ x, i }: { x: number; i: number }) {
  return (
    <g className="ass-card" data-i={i} style={{ transformOrigin: `${x + 9}px 44px` }}>
      <rect x={x} y={9} width={18} height={26} rx={4} />
      <circle cx={x + 9} cy={18} r={3.6} />
      <path d={`M${x + 3.5} 30 a5.5 5.5 0 0 1 11 0 Z`} />
    </g>
  );
}

const CONFETTI: ReadonlyArray<readonly [number, number, number]> = [
  [-150, 20, 0], [-110, 24, 1], [-70, 18, 2], [-30, 22, 0], [10, 20, 1], [-130, 14, 2], [-50, 15, 1], [-90, 26, 0],
];

export function SearchScene({ state }: { state: SceneState }) {
  return (
    <svg className="ass" data-state={state} viewBox="0 0 72 44" width="72" height="44" aria-hidden="true">
      {state === "ready" ? (
        <>
          <Card x={5} i={0} />
          <Card x={21} i={1} />
          <Card x={37} i={2} />
          <path className="ass-star" d="M63 3 L64.6 7.4 L69 9 L64.6 10.6 L63 15 L61.4 10.6 L57 9 L61.4 7.4 Z" />
        </>
      ) : state === "done" ? (
        <>
          <circle className="ass-badge" cx={36} cy={22} r={15} />
          <path className="ass-tick" d="M29 22.5 L34 27.5 L43.5 17.5" />
          {CONFETTI.map(([a, d, c], i) => (
            <rect key={i} className="ass-bit" data-c={c} x={35} y={21} width={2.6} height={4} rx={0.8}
              style={{ ["--a" as string]: `${a}deg`, ["--d" as string]: `${d}px`, animationDelay: `${0.35 + (i % 4) * 0.04}s` }} />
          ))}
        </>
      ) : (
        <>
          {PEOPLE.map((x, i) => <Person key={x} x={x} i={i} />)}
          {state === "looking" && (
            <>
              <g className="ass-move"><g transform="translate(0 21)"><Glass /></g></g>
              {PEOPLE.map((x, i) => <path key={x} className="ass-spark" data-i={i} d={`M${x + 5} 7 l1 2.4 l2.4 1 l-2.4 1 l-1 2.4 l-1 -2.4 l-2.4 -1 l2.4 -1 Z`} />)}
            </>
          )}
          {state === "waiting" && (
            <>
              <g transform="translate(60 29) rotate(-30)"><g className="ass-doze"><Glass /></g></g>
              {[0, 1, 2].map((i) => <text key={i} className="ass-z" x={62 + i * 3} y={13} style={{ animationDelay: `${i * 0.9}s` }}>z</text>)}
            </>
          )}
          {(state === "paused" || state === "off") && <g transform="translate(60 26)"><Glass paused={state === "paused"} /></g>}
        </>
      )}
    </svg>
  );
}

/** A number that counts up to where it is, and pops when it grows. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const [pop, setPop] = useState(0);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (value === start) return;
    if (value > start) setPop((n) => n + 1);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return setShown(value);
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 600);
      setShown(Math.round(start + (value - start) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span key={pop} className={pop ? "ass-n is-pop" : "ass-n"}>{shown}</span>;
}
