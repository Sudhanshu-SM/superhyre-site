import { FileText } from "@phosphor-icons/react";
import { addedLine } from "../../../campaignJd";
import type { JdState } from "../../../campaignJd";

/**
 * The job description, in the control bar: whether there is one and when it was added. Pressing it opens the same
 * popup as everywhere else (read, replace, upload); a new description redrafts the filters on the left.
 */
export function JdControl({ jd, onOpen }: { jd: JdState; onOpen: () => void }) {
  const has = !!jd.jd?.text?.trim();
  const reading = jd.status === "loading";
  const line = has && jd.jd ? addedLine(jd.jd) || "Added" : "Not added yet";
  return (
    <button type="button" className={`snc-ctl snc-jd${has ? "" : " is-missing"}`} onClick={onOpen}>
      <span className="snc-jd-icon" aria-hidden="true">
        <FileText size={18} />
      </span>
      <span className="snc-jd-words">
        <span className="snc-ctl-k">Job description</span>
        {reading ? <span className="snc-sk is-jd" aria-label="Reading" /> : <span className="snc-jd-line">{line}</span>}
      </span>
    </button>
  );
}
