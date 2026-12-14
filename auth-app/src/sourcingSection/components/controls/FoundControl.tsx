import { UsersThree } from "@phosphor-icons/react";
import type { Candidate } from "../../../sourcing";
import { Face } from "../../../Sourcing";

/**
 * People found, in the control bar: the total so far, as one number, beside the faces of the first three people in the
 * list (the list itself, in miniature, rather than a generic icon). How many are new lives with the list, not here.
 */
export function FoundControl({ people, reading, failed }: { people: readonly Candidate[]; reading: boolean; failed: boolean }) {
  const faces = people.slice(0, 3);
  const total = people.length;
  return (
    <div className="snc-ctl snc-found">
      {/* While the people are read, three shimmering circles hold the faces' place and a short bar the number's, so the
          control is the same width before and after and nothing beside it moves (owner, 14 Dec 2026). */}
      <span className={`snc-faces${faces.length || reading ? "" : " is-none"}`} aria-hidden="true">
        {reading ? [0, 1, 2].map((i) => <span key={i} className="snc-sk is-face" />)
          : faces.length ? faces.map((p) => <Face key={p.id} c={p} size={28} eager />) : <UsersThree size={18} />}
      </span>
      <span className="snc-found-words">
        <span className="snc-ctl-k">People found</span>
        {reading ? (
          <span className="snc-sk is-count" aria-label="Reading the people found" />
        ) : failed ? (
          <span className="snc-val is-problem">Couldn't read them</span>
        ) : total ? (
          <span className="snc-found-n" aria-label={`${total} people found`}>{total}</span>
        ) : (
          <span className="snc-val">None yet</span>
        )}
      </span>
    </div>
  );
}
