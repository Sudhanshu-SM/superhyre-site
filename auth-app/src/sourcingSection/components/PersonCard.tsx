import { BookmarkSimple, Check, LinkedinLogo, Question, X } from "@phosphor-icons/react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { Face, requirementLabel } from "../../Sourcing";
import type { Candidate } from "../../sourcing";
import { cardFactsOf, type CardRow, type Mark, type MustState } from "../model/card";
import type { FitTone } from "../model/feed";

export type PersonCardProps = {
  person: Candidate;
  /* The fit as two plain values, not an object made fresh on every render, so memo holds and a click elsewhere in the
     list re-renders only the cards it changed. */
  fitTone: FitTone;
  fitLabel: string;
  /** Said on the card only when the group it sits in does not already say it (Best fit groups by fit). */
  showFit: boolean;
  isNew: boolean;
  /** Just found: comes in with the warm wash. */
  arriving: boolean;
  /** Their profile is open on the right. */
  active: boolean;
  /** This member may shortlist and reject on the campaign. */
  mayDecide: boolean;
  /** On the shortlist already: the card offers taking them off it instead of Shortlist and Reject. */
  shortlisted?: boolean;
  /** The words the role asks for (model/card keywordsOf), marked on the card. */
  keywords: ReadonlySet<string>;
  /** The campaign's filter values (filterMarks.ts), marked where the card shows them whole. Kept by the page, so memo holds. */
  filterTerms: readonly string[];
  onOpen: (id: string) => void;
  onShortlist: (id: string) => void;
  onReject: (id: string) => void;
  onTakeBack?: (id: string) => void;
};

/** A press on a button or link inside the card is that control's, not "open this person". */
const fromControl = (e: MouseEvent | KeyboardEvent) => (e.target as HTMLElement).closest("button, a") !== null;

const MUST_ICON: Record<Exclude<MustState, "to check">, typeof Check> = { met: Check, missing: X };

/** The model's read without the name it starts with ("Asha: SEO writer for fintech." → "SEO writer for fintech."). */
const readOf = (p: Candidate) => (p.summary ?? "").replace(/^[^:]{1,40}:\s*/, "").trim();

/**
 * One person found, with as much as a résumé database shows on its results (owner, 13 Dec 2026: "keep the amount of info
 * of Naukri"), in one structure at every width:
 *   face | name, New, years, place, time per job ........................ fit, Shortlist, Reject
 *        | the model's one-line read
 *        | Current · Previous · Education   and   Key skills · Must-haves (met and missing named, the rest counted)
 * The two groups of rows stack in a narrow or middle feed and stand side by side in a wide one, so the card fills its
 * width instead of leaving it blank. A press anywhere else on the card opens their full profile beside the list.
 */
export const PersonCard = memo(function PersonCard({ person, fitTone, fitLabel, showFit, isNew, arriving, active, mayDecide, shortlisted = false, keywords, filterTerms, onOpen, onShortlist, onReject, onTakeBack }: PersonCardProps) {
  const fit = { tone: fitTone, label: fitLabel };
  const readText = readOf(person) || person.headline;
  const facts = useMemo(() => cardFactsOf(person, requirementLabel, keywords, filterTerms, readText), [person, keywords, filterTerms, readText]);
  const open = () => onOpen(person.id);
  const row = (label: CardRow["label"]) => facts.rows.find((r) => r.label === label);
  const now = row("Current");
  const before = row("Previous");
  const school = row("Education");
  const skills = row("Skills");
  const toCheck = (facts.must?.items ?? []).filter((i) => i.state === "to check").map((i) => i.text);

  /* Opened: the tag shrinks away and the green fades, over half a second, instead of vanishing. */
  const [clearing, setClearing] = useState(false);
  const wasNew = useRef(isNew);
  useEffect(() => {
    const cleared = wasNew.current && !isNew;
    wasNew.current = isNew;
    if (!cleared) return undefined;
    setClearing(true);
    const t = window.setTimeout(() => setClearing(false), 520);
    return () => window.clearTimeout(t);
  }, [isNew]);

  const career = Boolean(now || before || school);
  const match = Boolean(skills || facts.must);

  return (
    <article
      className={`snc-card${active ? " is-active" : ""}${arriving ? " is-arriving" : ""}${isNew ? " is-unread" : ""}${clearing ? " is-clearing" : ""}`}
      data-person={person.id}
      tabIndex={0}
      aria-current={active || undefined}
      aria-label={`${person.name}, ${fit.label}`}
      onClick={(e) => !fromControl(e) && open()}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !fromControl(e)) open();
      }}
    >
      <Face c={person} size={48} eager />
      {/* Not opened yet (owner, 13 Dec 2026): a green tag on the card's top-right corner, and the card reads as unread until
          they are, the way new mail does. A label, not a control: opening the card is what clears it. */}
      {(isNew || clearing) && <NewRibbon />}

      <div className="snc-pc">
        <div className="snc-top">
          <h3 className="snc-head">
            <span className="snc-name">{person.name}</span>
            {person.linkedinUrl && (
              <a className="snc-in" href={person.linkedinUrl} target="_blank" rel="noreferrer noopener" aria-label={`${person.name} on LinkedIn`}>
                <LinkedinLogo size={15} weight="fill" aria-hidden="true" />
              </a>
            )}
          </h3>
          <p className="snc-meta">
            {/* Plain words, no icon on each (an icon per fact is the commonest tell of a stock card). */}
            {facts.years && <span className="snc-meta-item">{facts.years}</span>}
            {facts.location && <span className="snc-meta-item"><Marked marks={facts.place} /></span>}
            {facts.tenure && <span className="snc-meta-item">{facts.tenure}</span>}
            {facts.flags.map((f) => <span key={f} className="snc-flag">{f}</span>)}
          </p>
          <div className="snc-end">
            {showFit && <span className={`snc-fit is-${fit.tone}`}>{fit.label}</span>}
            {shortlisted ? (
              <button
                type="button"
                className="snc-btn is-sm is-kept"
                disabled={!mayDecide || !onTakeBack}
                onClick={() => onTakeBack?.(person.id)}
                aria-label={`Take ${person.name} off the shortlist`}
                title={mayDecide ? "Take off the shortlist" : "Shortlisted"}
              >
                <BookmarkSimple size={14} weight="fill" aria-hidden="true" />
                <span className="snc-act-label">Shortlisted</span>
              </button>
            ) : mayDecide && (
              <>
                <button type="button" className="snc-btn is-sm is-keep" onClick={() => onShortlist(person.id)} aria-label={`Shortlist ${person.name}`}>
                  <BookmarkSimple size={14} weight="bold" aria-hidden="true" />
                  <span className="snc-act-label">Shortlist</span>
                </button>
                <button type="button" className="snc-btn is-sm is-icon" onClick={() => onReject(person.id)} aria-label={`Reject ${person.name}`} title="Reject">
                  <X size={14} weight="bold" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {readText && (
          <p className="snc-read">
            <span><Marked marks={facts.read} /></span>
          </p>
        )}

        {(career || match) && (
          <div className="snc-rows">
            {career && (
              <dl className="snc-col">
                {now && (
                  <Row label="Current" className="is-now">
                    <Marked marks={now.items[0] ?? []} />
                  </Row>
                )}
                {before && (
                  <Row label="Previous">
                    <Marked marks={before.items[0] ?? []} />
                    {before.more > 0 && <span className="snc-more"> +{before.more} more</span>}
                  </Row>
                )}
                {school && (
                  <Row label="Education">
                    <Marked marks={school.items[0] ?? []} />
                  </Row>
                )}
              </dl>
            )}
            {match && (
              <dl className="snc-col">
                {skills && (
                  <Row label="Key skills" className="is-wrap is-skills">
                    {skills.items.map((item, i) => (
                      <span key={i} className="snc-skill">
                        <Marked marks={item} />
                      </span>
                    ))}
                    {skills.more > 0 && <span className="snc-more">+{skills.more} more</span>}
                  </Row>
                )}
                {facts.must && (
                  <Row label="Must-haves" className="is-wrap is-checks">
                    <span className="snc-musts">
                      <b>{facts.must.met}</b> of {facts.must.total}
                    </span>
                    {facts.must.items.map((item) => {
                      if (item.state === "to check") return null;
                      const Icon = MUST_ICON[item.state];
                      return (
                        <span key={item.text} className={`snc-check is-${item.state}`}>
                          <Icon size={12} weight="bold" aria-label={item.state} />
                          {item.text}
                        </span>
                      );
                    })}
                    {/* Still to check: counted, not listed (the profile names them, and hovering here does). */}
                    {toCheck.length > 0 && (
                      <span className="snc-check is-to-check" title={toCheck.join("\n")}>
                        <Question size={12} weight="bold" aria-hidden="true" />
                        {toCheck.length} to check
                      </span>
                    )}
                  </Row>
                )}
              </dl>
            )}
          </div>
        )}
      </div>
    </article>
  );
});


function Row({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={`snc-row${className ? ` ${className}` : ""}`}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** A line with the words the role asks for marked. */
/**
 * New: a dark green band across the card's top-right corner, notched at its left end, wrapping over the right edge with
 * a fold tucked behind; a light glints across it now and then so the eye goes back to it.
 */
function NewRibbon() {
  return (
    <span className="snc-corner" aria-label="New">
      <svg width="62" height="28" viewBox="0 0 62 28" aria-hidden="true">
        <path className="snc-ribbon-fold" d="M54 22 H62 L54 28 Z" />
        <path className="snc-ribbon-band" d="M0 0 H62 V22 H0 L8 11 Z" />
      </svg>
      <span className="snc-ribbon-shine" aria-hidden="true" />
      <span className="snc-ribbon-text" aria-hidden="true">New</span>
    </span>
  );
}

function Marked({ marks }: { marks: readonly Mark[] }) {
  return (
    <>
      {marks.map((m, i) =>
        m.filter ? (
          <mark key={i} className="snc-filter" title={`Matches your filter: ${m.filter}`}>{m.text}</mark>
        ) : m.point ? (
          <mark key={i} className="snc-hit" title="A key point about this person">{m.text}</mark>
        ) : m.org ? (
          <mark key={i} className="snc-org">{m.text}</mark>
        ) : m.hit ? (
          <mark key={i} className="snc-hit">{m.text}</mark>
        ) : (
          <span key={i}>{m.text}</span>
        ),
      )}
    </>
  );
}
