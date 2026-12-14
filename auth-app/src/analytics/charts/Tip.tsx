import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Tip: the one tooltip layer every chart uses (plan 12.5). A mark says what its tooltip holds with two data attributes,
 * so a chart writes no tooltip code of its own:
 *
 *   <i data-tip-v="9" data-tip="moved to interview · week of 8 Dec" tabIndex={0} />
 *
 * The value comes first and bold, then the words. It shows on hover and on keyboard focus; the first one waits 120 ms,
 * and while one has been shown in the last second the next appears at once (moving along a row of columns reads every
 * one without waiting). Position is read from the mark when the pointer or focus arrives, never in a scroll handler.
 */
export function Tip({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ v: string; t: string; x: number; y: number } | null>(null);
  const lastShown = useRef(0);
  const timer = useRef<number | null>(null);

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const show = useCallback((target: EventTarget | null) => {
    const el = target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null;
    const box = host.current;
    if (!el || !box || !box.contains(el)) return;
    clear();
    const place = () => {
      const a = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      setTip({ v: el.dataset.tipV ?? "", t: el.dataset.tip ?? "", x: a.left - b.left + a.width / 2, y: a.top - b.top });
      lastShown.current = Date.now();
    };
    if (Date.now() - lastShown.current < 1000) place();
    else timer.current = window.setTimeout(place, 120);
  }, []);

  const hide = useCallback(() => {
    clear();
    setTip((t) => {
      if (t) lastShown.current = Date.now();
      return null;
    });
  }, []);

  useEffect(() => clear, []);

  return (
    <div
      ref={host}
      className={`axc-tiphost${className ? ` ${className}` : ""}`}
      onPointerOver={(e) => show(e.target)}
      onPointerLeave={hide}
      onFocus={(e) => show(e.target)}
      onBlur={hide}
    >
      {children}
      {tip && (
        <div className="axc-tip" role="tooltip" style={{ transform: `translate(calc(${Math.round(tip.x)}px - 50%), calc(${Math.round(tip.y)}px - 100% - 8px))` }}>
          {tip.v && <b>{tip.v}</b>}
          {tip.v && tip.t ? " " : ""}
          {tip.t}
        </div>
      )}
    </div>
  );
}

/** The two attributes of a mark with a tooltip. */
export const tipOf = (value: string | number, words: string): { "data-tip-v": string; "data-tip": string } => ({
  "data-tip-v": String(value),
  "data-tip": words,
});
