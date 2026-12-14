import type { CSSProperties } from "react";

/**
 * A person still on their way, drawn in the shape of a PersonCard row so nothing jumps when they land:
 *   face | name, years, place .............................. Shortlist, Reject
 *        | the one-line read
 *        | Current · Previous · Education   and   Key skills · Must-haves
 * A soft light sweeps across every bar (transform only, on the compositor). With reduced motion the bars stay still.
 */
export function CardSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <div className="snc-skc" style={{ "--sk-delay": `${delay}s` } as CSSProperties} aria-hidden="true">
      <span className="snc-sk snc-sk-face" />
      <div className="snc-skc-main">
        <div className="snc-skc-top">
          <span className="snc-sk is-name" />
          <span className="snc-sk is-meta" />
          <span className="snc-sk is-meta is-short" />
          <span className="snc-skc-btns">
            <span className="snc-sk is-btn" />
            <span className="snc-sk is-btn is-icon" />
          </span>
        </div>
        <span className="snc-sk is-read" />
        <div className="snc-skc-rows">
          <div className="snc-skc-col">
            {["is-wide", "is-mid", "is-wide"].map((width, i) => (
              <div key={i} className="snc-skc-fact">
                <span className="snc-sk is-label" />
                <span className={`snc-sk ${width}`} />
              </div>
            ))}
          </div>
          <div className="snc-skc-col">
            {["is-mid", "is-wide"].map((width, i) => (
              <div key={i} className="snc-skc-fact">
                <span className="snc-sk is-label" />
                <span className={`snc-sk ${width}`} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** People still on their way, in one list like the real one; announced once for screen readers. */
export function SkeletonList({ count = 5, label }: { count?: number; label?: string }) {
  return (
    <div className="snc-sklist" {...(label ? { role: "status", "aria-label": label } : { "aria-hidden": true })}>
      {Array.from({ length: count }, (_, i) => (
        <CardSkeleton key={i} delay={i * 0.08} />
      ))}
    </div>
  );
}
