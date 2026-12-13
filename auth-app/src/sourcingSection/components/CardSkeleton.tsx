import type { CSSProperties } from "react";

/**
 * A card still on its way: the shape of a PersonCard (face; name, meta and four rows; the fit and two buttons) in
 * warm sand, with a soft peach glint passing over it. Every bar shares one light (sourcingSection.css), so the glint
 * crosses the whole card, and the next, as one sweep rather than each bar blinking on its own. With reduced motion the
 * glint stays still.
 */
export function CardSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <div className="snc-skc" style={{ "--sk-delay": `${delay}s` } as CSSProperties} aria-hidden="true">
      <span className="snc-sk snc-sk-face" />
      <div className="snc-skc-lines">
        <span className="snc-sk is-name" />
        <span className="snc-sk is-meta" />
        {["is-wide", "is-mid", "is-short", "is-mid"].map((width, i) => (
          <div key={i} className="snc-skc-fact">
            <span className="snc-sk is-label" />
            <span className={`snc-sk ${width}`} />
          </div>
        ))}
      </div>
      <div className="snc-skc-side">
        <span className="snc-sk is-fit" />
        <span className="snc-sk is-bar" />
        <span className="snc-skc-btns">
          <span className="snc-sk is-btn" />
          <span className="snc-sk is-btn is-primary" />
        </span>
      </div>
    </div>
  );
}

/** Cards still on their way, one after another; announced once for screen readers. */
export function SkeletonList({ count = 5, label }: { count?: number; label?: string }) {
  return (
    <div className="snc-sklist" {...(label ? { role: "status", "aria-label": label } : { "aria-hidden": true })}>
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} delay={i * 0.12} />
      ))}
    </div>
  );
}
