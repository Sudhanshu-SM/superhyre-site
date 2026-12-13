import type { ReactNode } from "react";

/**
 * The bar across the top of the Sourcing page. Left: the campaign (a picker: its name, and under it the company and who
 * made it). Then, spaced evenly to the right edge, one label-over-value control each: the people found (with the search
 * history), the job description, where to search, automated search. Actions on the people themselves (mark all seen,
 * score the rest) live with the people, not here, so the campaign's corner stays two calm lines (owner, 11 Dec 2026).
 */
export function ControlBar({ campaign, end, children }: {
  /** The campaign picker, or the campaign's name. */
  campaign: ReactNode;
  /** At the far right edge, apart from the spaced controls: the search history. */
  end?: ReactNode;
  children: ReactNode;
}) {
  return (
    <header className="snc-bar">
      <div className="snc-bar-id">{campaign}</div>
      <div className="snc-bar-ctls">{children}</div>
      {end && <div className="snc-bar-end">{end}</div>}
    </header>
  );
}
