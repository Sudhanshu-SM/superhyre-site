import { CaretDown, Database } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { SOURCES, type SourceMode } from "../../../sources";
import { SourcesList } from "../../../SourcesChip";

/**
 * Where the campaign's searches look (DB-1, DB-2, our database): one button that says the current choice, and the same
 * list the composer's chip uses, opening below it. Changing it keeps every filter.
 */
export function SourcePicker({ mode, disabled, onChange }: { mode: SourceMode; disabled: boolean; onChange: (mode: SourceMode) => void }) {
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const away = (e: PointerEvent) => {
      if (!holder.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", esc, true);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", esc, true);
    };
  }, [open]);

  return (
    <div className="snc-ctl snc-source" ref={holder}>
      <span className="snc-ctl-k">Search in</span>
      <button
        type="button"
        className="snc-pick"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        title={SOURCES[mode].hint}
        onClick={() => setOpen((o) => !o)}
      >
        <Database size={16} aria-hidden="true" />
        <span className="snc-pick-l">{SOURCES[mode].label}</span>
        <CaretDown size={12} weight="bold" aria-hidden="true" className={open ? "is-open" : undefined} />
      </button>
      {open && (
        <div className="snc-pop">
          <SourcesList
            detailed
            value={mode}
            onPick={(next) => {
              setOpen(false);
              if (next !== mode) onChange(next);
            }}
          />
        </div>
      )}
    </div>
  );
}
