import { useRef, useState } from "react";
import type { AutoSearchStatus } from "../../../api/autoSearch";
import { saveAutoSearch } from "../../../api/autoSearch";
import { Switch } from "../../../autoControls";
import { openAutoSearch } from "../../../autoSearchOpen";
import { sceneOf, shortWords } from "../../../autoSearchWords";
import { SearchScene } from "../../../AutoSearchScene";
import { refreshCampaign } from "../../../campaignStore";

/**
 * Automated search, in the control bar: its scene (looking, dozing between batches, people waiting, paused), where it
 * stands in a few words (a press on them opens the one settings panel, shared with the sidebar), and a switch.
 *
 * The first time it is turned on, the settings open with the defaults and the cost, so nobody starts spending by accident.
 */
export function AutoSearchControl({ campaignId, status, saved, mayChange }: {
  campaignId: string;
  status: AutoSearchStatus | null;
  /** The campaign has automated search settings already. */
  saved: boolean;
  mayChange: boolean;
}) {
  const [busy, setBusy] = useState(false);
  /* The panel opens right under the control, whether its words or the first switch-on opened it. */
  const box = useRef<HTMLDivElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const on = !!status && status.state !== "off";

  const flip = async (next: boolean) => {
    setProblem(null);
    if (next && !saved) {
      openAutoSearch(campaignId, true, box.current);
      return;
    }
    setBusy(true);
    try {
      await saveAutoSearch(campaignId, { on: next });
      refreshCampaign(campaignId);
    } catch (e) {
      setProblem(e instanceof Error && e.message ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="snc-ctl snc-auto" data-state={status?.state ?? "off"} ref={box}>
      {/* No separate Settings button (owner, 11 Dec 2026): the switch turns it on and off (the first time with the settings
          shown), and the scene and its words open the settings and progress. */}
      <button
        type="button"
        className="snc-auto-open"
        disabled={!mayChange && !on}
        title="Automated search settings and progress"
        onClick={() => openAutoSearch(campaignId, !on, box.current)}
      >
        <SearchScene state={sceneOf(status)} />
        <span className="snc-auto-words">
          <span className="snc-ctl-k">Automated search</span>
          <span className={`snc-auto-state${problem ? " is-problem" : ""}`} role="status">
            {problem ?? (on ? shortWords(status) : "Off")}
          </span>
        </span>
      </button>
      {mayChange && (
        <Switch on={on} disabled={busy} label={on ? "Turn automated search off" : "Turn automated search on"} onChange={(v) => void flip(v)} />
      )}
    </div>
  );
}
