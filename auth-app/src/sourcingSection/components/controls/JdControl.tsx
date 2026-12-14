import { addedLine } from "../../../campaignJd";
import type { JdState } from "../../../campaignJd";

/**
 * The job description, in the control bar: whether there is one and when it was added. Pressing it opens the same
 * popup as everywhere else (read, replace, upload); a new description redrafts the filters on the left.
 *
 * Its mark is the document itself, drawn small (13 Dec 2026): a page with its title in the brand's orange and a few
 * lines of text when there is one, an empty dashed page with a plus when there isn't. Hovering lifts the page a little,
 * as a hand picks one up.
 */
export function JdControl({ jd, onOpen }: { jd: JdState; onOpen: () => void }) {
  const has = !!jd.jd?.text?.trim();
  const reading = jd.status === "loading";
  const line = has && jd.jd ? addedLine(jd.jd) || "Added" : "Not added yet";
  const cut = line.indexOf(" by ");
  return (
    <button type="button" className={`snc-ctl snc-jd${has ? "" : " is-missing"}`} onClick={onOpen}>
      <JdSheet has={has || reading} />
      <span className="snc-jd-words">
        <span className="snc-ctl-k">Job description</span>
        {reading ? (
          <span className="snc-sk is-jd" aria-label="Reading" />
        ) : cut > 0 ? (
          <span className="snc-jd-line">
            {line.slice(0, cut)}
            <span className="snc-jd-by">{line.slice(cut)}</span>
          </span>
        ) : (
          <span className="snc-jd-line">{line}</span>
        )}
      </span>
    </button>
  );
}

function JdSheet({ has }: { has: boolean }) {
  return (
    <svg className="snc-jd-sheet" width="28" height="34" viewBox="0 0 28 34" aria-hidden="true">
      <path className="sheet" d="M4.5 1h12.4L27 11.1V29.5a3.5 3.5 0 0 1-3.5 3.5h-19A3.5 3.5 0 0 1 1 29.5v-25A3.5 3.5 0 0 1 4.5 1Z" />
      <path className="fold" d="M16.9 1v6.6a3.5 3.5 0 0 0 3.5 3.5H27" />
      {has ? (
        <>
          <rect className="title" x="5.5" y="9" width="8.5" height="2.8" rx="1.4" />
          <rect className="text" x="5.5" y="15.5" width="16" height="1.8" rx="0.9" />
          <rect className="text" x="5.5" y="20" width="16" height="1.8" rx="0.9" />
          <rect className="text" x="5.5" y="24.5" width="10.5" height="1.8" rx="0.9" />
        </>
      ) : (
        <path className="plus" d="M14 15.5v8M10 19.5h8" />
      )}
    </svg>
  );
}
