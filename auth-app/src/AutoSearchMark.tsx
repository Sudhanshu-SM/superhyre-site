import type { AutoSearchStatus } from "./api/autoSearch";
import { markWords } from "./autoSearchWords";
import "./autoSearch.css";

/**
 * Automated search's mark: a radar sweep drawn in SVG (a faint ring, an arm, and a quarter arc). It is the same everywhere it shows,
 * because it says a state (docs/plans/automated-search.md). The arc turns, once every 3 s, only while a batch is being found; with
 * reduced motion it never moves. It is not a badge and not the loader (that is the logo inside a ring): nothing here encircles anything.
 *
 * Off draws nothing. Colours: searching uses the accent text; on is ink-2; resting, used up and paused are ink-3.
 */
export function AutoSearchMark({
  status,
  size = 16,
  onClick,
  className,
}: {
  status: AutoSearchStatus | null | undefined;
  size?: 14 | 16;
  /** Opens the settings: the mark becomes a button. */
  onClick?: (anchor: HTMLElement) => void;
  className?: string;
}) {
  const words = markWords(status);
  if (!status || !words) return null;
  const svg = (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="asm-svg">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.25" opacity="0.3" />
      <g className="asm-sweep">
        <path d="M8 8 L8 1.75" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />
        <path d="M8 1.75 A6.25 6.25 0 0 1 14.25 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
  const cls = `asm is-${status.state}${className ? ` ${className}` : ""}`;
  if (!onClick)
    return (
      <span className={cls} title={words} role="img" aria-label={words}>
        {svg}
      </span>
    );
  return (
    <button
      type="button"
      className={cls}
      title={words}
      aria-label={`Automated search: ${words}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e.currentTarget);
      }}
    >
      {svg}
    </button>
  );
}
