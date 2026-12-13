import { ArrowUp } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import type { Candidate } from "../../sourcing";
import type { FeedGroup, FitTone } from "../model/feed";
import { IncomingSlot } from "./IncomingSlot";
import { PersonCard } from "./PersonCard";

/** The console's ease-out: quick to start, soft to land. */
const EASE = [0.23, 1, 0.32, 1] as const;
/** Between people arriving together: each lands a beat after the one before. */
const STAGGER_S = 0.11;

export type FeedPeopleProps = {
  groups: readonly FeedGroup[];
  fitOf: (person: Candidate) => { tone: FitTone; label: string };
  isNew: (person: Candidate) => boolean;
  arrived: ReadonlySet<string>;
  openId: string | null;
  mayDecide: boolean;
  /** The words the role asks for, marked on every card. */
  keywords: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onShortlist: (id: string) => void;
  onReject: (id: string) => void;
};

/**
 * The middle column: Show at the top, then the people found, in groups. While a search runs, a card on its way sits at the
 * top. When people arrive, the cards already there glide down to make room and each new card drops into the gap and
 * settles, with a warm wash that fades; people arriving together land one after another. A decided card slides aside
 * and the gap closes. With reduced motion, cards simply appear and go.
 */
export function PeopleFeed({ toolbar, notices, empty, incoming, ...people }: FeedPeopleProps & {
  toolbar: ReactNode;
  /** Lines above the list (not scored yet, similar people to reject, a suggested change). */
  notices: ReactNode;
  /** Shown instead of the list when there is nobody to show. */
  empty: ReactNode;
  /** What is searching right now, in words, for the card on its way at the top; null when nothing is. */
  incoming: string | null;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const arrivedOutOfView = scrolled && people.arrived.size > 0;

  return (
    <section className="snc-feed" aria-label="People found">
      {toolbar && <div className="snc-feed-top">{toolbar}</div>}
      <div className="snc-feed-scroll" ref={scroller} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 160)}>
        {notices}
        {empty ?? (
          <>
            <IncomingSlot line={incoming} />
            <FeedGroups {...people} />
          </>
        )}
      </div>
      <AnimatePresence>
        {arrivedOutOfView && (
          <motion.button
            type="button"
            className="snc-jump"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EASE }}
            onClick={() => scroller.current?.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <ArrowUp size={14} weight="bold" aria-hidden="true" />
            {people.arrived.size} new {people.arrived.size === 1 ? "person" : "people"}
          </motion.button>
        )}
      </AnimatePresence>
    </section>
  );
}

function FeedGroups({ groups, fitOf, isNew, arrived, openId, mayDecide, keywords, onOpen, onShortlist, onReject }: FeedPeopleProps) {
  const still = useReducedMotion();
  /* The open person's card is kept in view as the arrow keys move down the list. */
  useEffect(() => {
    if (!openId) return;
    document.querySelector(`.snc-card[data-person="${CSS.escape(openId)}"]`)?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [openId, still]);

  /* People who just arrived, in the order they are drawn: the stagger follows them, not their place in a group. */
  const arrivalOrder = new Map<string, number>();
  for (const group of groups) for (const person of group.people) if (arrived.has(person.id)) arrivalOrder.set(person.id, arrivalOrder.size);

  return (
    <AnimatePresence initial={false}>
      {groups.map((group) => (
        <motion.section
          key={group.key}
          className="snc-group"
          layout={still ? false : "position"}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: still ? 0 : 0.24, ease: EASE }}
        >
          {group.title && <h2 className="snc-batch">{group.title}</h2>}
          <ul className="snc-list">
            <AnimatePresence initial={false}>
              {group.people.map((person) => (
                <motion.li
                  key={person.id}
                  className="snc-item"
                  layout={still ? false : "position"}
                  initial={{ height: 0, opacity: 0, y: -16, scale: 0.98 }}
                  animate={{ height: "auto", opacity: 1, y: 0, scale: 1 }}
                  exit={
                    still
                      ? { height: 0, opacity: 0, transition: { duration: 0 } }
                      : {
                          opacity: 0,
                          x: 32,
                          height: 0,
                          transition: {
                            opacity: { duration: 0.2, ease: EASE },
                            x: { duration: 0.24, ease: EASE },
                            height: { duration: 0.3, ease: EASE, delay: 0.12 },
                          },
                        }
                  }
                  transition={still ? { duration: 0 } : arrive((arrivalOrder.get(person.id) ?? 0) * STAGGER_S)}
                >
                  <PersonCard
                    person={person}
                    fit={fitOf(person)}
                    showFit={!group.namesFit}
                    isNew={isNew(person)}
                    arriving={arrived.has(person.id)}
                    active={person.id === openId}
                    mayDecide={mayDecide}
                    keywords={keywords}
                    onOpen={onOpen}
                    onShortlist={onShortlist}
                    onReject={onReject}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </motion.section>
      ))}
    </AnimatePresence>
  );
}

/**
 * How a card lands: the gap opens with the console's ease-out, then the card drops in and settles on a soft spring
 * (no bounce), fading up a moment after the gap starts so it never shows half-clipped.
 */
function arrive(delay: number) {
  return {
    height: { duration: 0.46, ease: EASE, delay },
    opacity: { duration: 0.32, ease: EASE, delay: delay + 0.1 },
    y: { type: "spring", stiffness: 260, damping: 30, mass: 0.9, delay: delay + 0.06 },
    scale: { type: "spring", stiffness: 260, damping: 30, mass: 0.9, delay: delay + 0.06 },
    layout: { duration: 0.46, ease: EASE },
  } as const;
}
