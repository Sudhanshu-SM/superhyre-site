import { createContext, useContext } from "react";
import { splitByTerms } from "./filterMarks";

/** The campaign's filter values for everything under it (a profile sheet), so each line need not be handed them. */
export const FilterTermsContext = createContext<readonly string[]>([]);
/** The judge's essential points about the person shown (Candidate.keyPoints), for everything under it. */
export const KeyPointsContext = createContext<readonly string[]>([]);

/**
 * A line of a profile with two marks, two shades of one orange (owner, 17 Dec 2026): a value the campaign's filters ask
 * for (filterMarks.ts), deeper, and an essential point the judge named about this person, lighter. A filter's value wins
 * where both cover the same words. Each mark says what it is when pointed at. With neither, it is the plain text.
 */
export function FilterMarked({ text, terms }: { text: string; terms?: readonly string[] }) {
  const fromAbove = useContext(FilterTermsContext);
  const points = useContext(KeyPointsContext);
  const list = terms ?? fromAbove;
  if ((!list.length && !points.length) || !text) return <>{text}</>;
  return (
    <>
      {splitByTerms(text, list).flatMap((p, i) =>
        p.term
          ? [<mark key={i} className="fm-hit" title={`Matches your filter: ${p.term}`}>{p.text}</mark>]
          : splitByTerms(p.text, points).map((q, j) =>
              q.term ? (
                <mark key={`${i}.${j}`} className="fm-point" title="A key point about this person">{q.text}</mark>
              ) : (
                <span key={`${i}.${j}`}>{q.text}</span>
              ),
            ),
      )}
    </>
  );
}
