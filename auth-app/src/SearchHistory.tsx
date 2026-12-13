import { ArrowsClockwise, ChatCircle, ClockCounterClockwise, MagnifyingGlass } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { foundWords, readSearchRuns, startedWords, stateWords, whenWords, whereWords } from "./searchHistory";
import type { SearchRun } from "./searchHistory";
import { ShimmerRegion, ShimmerText } from "./components/Shimmer";
import { Dialog, LoadFailed } from "./ui";
import "./roles.css";
import "./searchHistory.css";

/**
 * A campaign's searches, one card each, newest first, in the popup the Search history button at the far right of the Sourcing
 * page's header opens: who or what ran it and when, where it looked, how many it found of how many asked, what it looked for,
 * and the first people it found. Only searches: filter changes are not shown here (owner, 11 Dec 2026). Nothing is read from
 * the server until it opens.
 */

/** A face for someone a search found: their photo, or their initials. */
function Mini({ name, photo }: { name: string; photo: string | null }): JSX.Element {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return photo ? <img className="shy-face" src={photo} alt="" loading="lazy" /> : <span className="shy-face" aria-hidden="true">{initials}</span>;
}

const STARTED_ICON = { person: MagnifyingGlass, chat: ChatCircle, automated: ArrowsClockwise } as const;

/** One search, as a card: who or what ran it and when, where it looked, who it found. */
export function SearchRunCard({ run, now }: { run: SearchRun; now?: Date }): JSX.Element {
  const Icon = STARTED_ICON[run.started];
  const state = stateWords(run);
  const more = run.found - run.people.length;
  return (
    <li className={`shy-card${run.status === "failed" ? " is-failed" : ""}`}>
      <div className="shy-card-top">
        <span className={`shy-card-icon is-${run.started}`} aria-hidden="true"><Icon size={16} weight="bold" /></span>
        <span className="shy-card-who">{startedWords(run)}</span>
        <span className="shy-card-when">{now ? whenWords(run.at, now) : whenWords(run.at)}</span>
      </div>
      <dl className="shy-facts">
        <div><dt>Searched</dt><dd>{whereWords(run)}</dd></div>
        <div><dt>Found</dt><dd><b>{foundWords(run.found)}</b>{run.asked ? <span className="shy-dim"> of {run.asked} asked</span> : null}</dd></div>
        {run.excluded > 0 && <div><dt>Left out</dt><dd>{run.excluded} by your Exclude filters</dd></div>}
        {run.credits > 0 && <div><dt>Credits</dt><dd>{Math.round(run.credits * 10) / 10}</dd></div>}
      </dl>
      {run.line && <p className="shy-looked">{run.line}</p>}
      {state && <p className={`shy-state${run.status === "failed" ? " is-problem" : ""}`}>{state}</p>}
      {run.people.length > 0 && (
        <div className="shy-people">
          <span className="shy-faces">{run.people.map((p) => <Mini key={p.id} name={p.name} photo={p.photo} />)}</span>
          <span className="shy-names">
            {run.people.map((p) => p.name).join(", ")}
            {more > 0 && <span className="shy-dim"> and {more} more</span>}
          </span>
        </div>
      )}
    </li>
  );
}

/** The popup's frame: the title, the middle (which scrolls), and Close at the foot. */
function Frame({ children, onClose }: { children: JSX.Element; onClose: () => void }): JSX.Element {
  return (
    <div className="rl-dlg shy">
      <header className="rl-dlg-h">
        <h2 className="t-title">Search history</h2>
      </header>
      <div className="shy-body">{children}</div>
      <footer className="rl-dlg-f">
        <span />
        <button type="button" className="ct-btn" autoFocus onClick={onClose}>Close</button>
      </footer>
    </div>
  );
}

/** The searches, read. */
export function SearchHistoryView({ runs, now, onClose }: { runs: readonly SearchRun[]; now?: number; onClose: () => void }): JSX.Element {
  return (
    <Frame onClose={onClose}>
      {runs.length === 0 ? (
        <p className="shy-none t-body">No searches yet. Press Search, or switch on automated search.</p>
      ) : (
        <ul className="shy-cards">
          {runs.map((r) => <SearchRunCard key={r.id} run={r} now={now === undefined ? undefined : new Date(now)} />)}
        </ul>
      )}
    </Frame>
  );
}

/** While the searches are on their way: the real title, and the room the cards will fill. */
export function SearchHistoryWait({ onClose }: { onClose: () => void }): JSX.Element {
  return (
    <Frame onClose={onClose}>
      <ShimmerRegion label="Reading the searches">
        <ShimmerText lines={6} h={14} gap={12} />
      </ShimmerRegion>
    </Frame>
  );
}

/** The searches could not be read. */
export function SearchHistoryFailed({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }): JSX.Element {
  return (
    <Frame onClose={onClose}>
      <LoadFailed what="The searches" compact onRetry={onRetry} />
    </Frame>
  );
}

/** What the popup holds while it is open: the searches, read when it opens. */
export function SearchHistoryPanel({ campaignId, onClose }: { campaignId: string; onClose: () => void }): JSX.Element {
  const [runs, setRuns] = useState<readonly SearchRun[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    setFailed(false);
    readSearchRuns(campaignId)
      .then((list) => { if (live) setRuns(list); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [campaignId, reload]);

  if (runs === null) return failed ? <SearchHistoryFailed onRetry={() => setReload((n) => n + 1)} onClose={onClose} /> : <SearchHistoryWait onClose={onClose} />;
  return <SearchHistoryView runs={runs} onClose={onClose} />;
}

/** The popup. */
export function SearchHistoryPopup({ open, onClose, campaignId }: { open: boolean; onClose: () => void; campaignId: string }): JSX.Element {
  return (
    <Dialog open={open} onClose={onClose} label="Search history" size="lg">
      <SearchHistoryPanel campaignId={campaignId} onClose={onClose} />
    </Dialog>
  );
}

/** The Search history button for the Sourced page's header (its real campaign), with the popup it opens. */
export function SearchHistoryButton({ campaignId, iconOnly = false }: {
  campaignId: string;
  /** Just the icon, named by its tooltip and label (the Sourcing page's header, at its right edge). */
  iconOnly?: boolean;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  if (iconOnly) {
    return (
      <>
        <button type="button" className="snc-icon-btn" onClick={() => setOpen(true)} aria-label="Search history" title="Search history">
          <ClockCounterClockwise size={18} aria-hidden="true" />
        </button>
        <SearchHistoryPopup open={open} onClose={() => setOpen(false)} campaignId={campaignId} />
      </>
    );
  }
  return (
    <>
      <button type="button" className="cw-btn" onClick={() => setOpen(true)}>
        <ClockCounterClockwise size={14} weight="bold" aria-hidden="true" />
        Search history
      </button>
      <SearchHistoryPopup open={open} onClose={() => setOpen(false)} campaignId={campaignId} />
    </>
  );
}
