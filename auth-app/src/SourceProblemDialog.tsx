import { Dialog } from "./ui";

/**
 * Why a search's outside source brought nobody, as the server says it (`SourceProblem` in @superhyre/shared): switched off,
 * the search turned down (most often an account out of credit), everyone for these filters already found, the workspace's
 * allowance spent for now, or the source did not answer. `failed`: the search itself stopped, with the server's own words.
 */
export type SourceProblem = "off" | "refused" | "ran_out" | "daily" | "unreachable";
export type SearchTrouble = { why: SourceProblem | "failed"; error?: string | null; /** New people the search still found in your own database. */ found?: number };

/** Who met it: a search a person started, or automated search on its own. */
export type TroubleFrom = "search" | "auto";

/** The pop-up's words. Sources are never named: "outside sources" and "your database" only. */
export function troubleWords(t: SearchTrouble, from: TroubleFrom): { title: string; body: string } {
  const auto = from === "auto";
  const n = t.found ?? 0;
  const ownDb = auto
    ? "It found no one new this time."
    : n > 0
      ? `This search only looked in your own database, and found ${n} new ${n === 1 ? "person" : "people"} there.`
      : "This search only looked in your own database, and found no one new there.";
  switch (t.why) {
    case "off":
      return {
        title: auto ? "Automated search can't reach outside sources" : "Outside sources are switched off",
        body: `The source we find new people in isn't available for your workspace right now. ${ownDb} This is on our side, not a problem with your search.`,
      };
    case "refused":
      return {
        title: auto ? "Automated search was turned down" : "The search was turned down",
        body: `The outside source refused the search. This is on our side, not a problem with your search. ${ownDb}`,
      };
    case "daily":
      return {
        title: "Search allowance used up for now",
        body: `Your workspace has used its allowance for finding new people. ${ownDb} It refills tomorrow.`,
      };
    case "ran_out":
      return {
        title: "No one new left for these filters",
        body: "Everyone who matches these filters has already been found. Widen them, for example with more titles, cities or years of experience, to find more.",
      };
    case "unreachable":
      return {
        title: "Couldn't reach the source",
        body: auto
          ? "The source didn't answer, so this batch found no one. Automated search tries again on its next batch."
          : "The source didn't answer, even when asked again, so nothing was searched. Try again in a minute.",
      };
    default:
      return {
        title: "The search stopped",
        body: t.error?.trim() || "The search stopped before it finished. Try again.",
      };
  }
}

/** Searching again can help: the source was busy, or the search stopped part way. Not for a switched-off or used-up source. */
export const canRetry = (t: SearchTrouble): boolean => t.why === "unreachable" || t.why === "failed";

/**
 * The pop-up said when a search, or automated search, could not get people from its source: what happened, in plain
 * words, and what to do. Try again appears only where trying again can help.
 */
export function SourceProblemDialog({ trouble, from, onClose, onRetry }: {
  trouble: SearchTrouble | null;
  from: TroubleFrom;
  onClose: () => void;
  onRetry?: (() => void) | undefined;
}): JSX.Element {
  const words = trouble ? troubleWords(trouble, from) : { title: "", body: "" };
  const retry = trouble && onRetry && canRetry(trouble) ? onRetry : null;
  return (
    <Dialog open={!!trouble} onClose={onClose} label={words.title || "Search problem"} size="md">
      <div className="rl-dlg is-confirm" role="alertdialog" aria-describedby="sp-body">
        <header className="rl-dlg-h">
          <h2 className="t-title">{words.title}</h2>
          <p id="sp-body" className="t-body rl-dlg-b">{words.body}</p>
        </header>
        <footer className="rl-dlg-f">
          <span />
          {retry ? (
            <>
              <button type="button" className="ct-btn" onClick={onClose}>Close</button>
              <button type="button" className="ct-btn is-primary" autoFocus onClick={() => { onClose(); retry(); }}>Try again</button>
            </>
          ) : (
            <button type="button" className="ct-btn is-primary" autoFocus onClick={onClose}>OK</button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}

/** Automated search's problem is shown once for each time it began (`at`), per browser: a dismissed one stays dismissed. */
const SEEN_KEY = (campaignId: string) => `superhyre.autoProblemSeen.${campaignId}`;
export function autoProblemSeen(campaignId: string, at: string): boolean {
  try { return localStorage.getItem(SEEN_KEY(campaignId)) === at; } catch { return false; }
}
export function markAutoProblemSeen(campaignId: string, at: string): void {
  try { localStorage.setItem(SEEN_KEY(campaignId), at); } catch { /* private mode: it shows again next visit */ }
}
