import { Info } from "@phosphor-icons/react";
import { type CSSProperties, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import "./infoTip.css";

/**
 * An (i) that holds the words a control does not need on screen (owner, 8 Dec: "components based rather than text based ... an i
 * button would be nice for texts"). Opens on hover, focus or press; Escape or a press elsewhere closes it.
 */
export function InfoTip({ label, children, align = "start" }: { label: string; children: ReactNode; align?: "start" | "end" }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<CSSProperties>({});

  // Placed against the window, so a sidebar or card that clips its contents never cuts it off.
  useLayoutEffect(() => {
    if (!open || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const width = 232;
    const left = align === "end" ? r.right + 8 - width : r.left - 8;
    setAt({ top: r.bottom + 6, left: Math.max(8, Math.min(left, window.innerWidth - width - 8)) });
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) { setOpen(false); setPinned(false); }
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); setPinned(false); }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span
      ref={box}
      className="itip"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => !pinned && setOpen(false)}
    >
      <button
        type="button"
        className="itip-b"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => !pinned && setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((p) => !p);
          setOpen((o) => !(o && pinned));
        }}
      >
        <Info size={14} weight="bold" aria-hidden="true" />
      </button>
      {open && (
        <span id={id} role="tooltip" className="itip-t" style={at}>
          {children}
        </span>
      )}
    </span>
  );
}
