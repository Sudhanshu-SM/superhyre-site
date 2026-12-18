import { ArrowUp } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { memo, startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Candidate } from "../../sourcing";
import type { FeedGroup, FitTone } from "../model/feed";
import { IncomingSlot } from "./IncomingSlot";
import { PersonCard, type PersonCardProps } from "./PersonCard";

/** The console's ease-out: quick to start, soft to land. */
const EASE = [0.23, 1, 0.32, 1] as const;
/** Between people arriving together: each lands a beat after the one before. */
const STAGGER_S = 0.11;
/* Opening the page draws one screen of rows at once and the rest in small batches on the frames after (owner, 14 Dec
   2026: the page froze ~145 ms drawing all sixty rows with their motion wrappers in one frame). */
const FIRST_DRAW = 12;
const NEXT_DRAW = 12;

export type FeedPeopleProps = {
  groups: readonly FeedGroup[];
  fitOf: (person: Candidate) => { tone: FitTone; label: string };
  isNew: (person: Candidate) => boolean;
  arrived: ReadonlySet<string>;
  openId: string | null;
  mayDecide: boolean;
  /** The words the role asks for, marked on every card. */
  keywords: ReadonlySet<string>;
  /** The campaign's filter values, marked where a card shows them whole. */
  filterTerms: readonly string[];
  onOpen: (id: string) => void;
  onShortlist: (id: string) => void;
  onReject: (id: string) => void;
  /** The Shortlisted list: every card is on the shortlist and offers taking them off it. */
  shortlistedList?: boolean;
  onTakeBack?: (id: string) => void;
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
  const topMark = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  /* "Scrolled down" from a marker watched off the main thread, not from reading scrollTop on every scroll event: a read
     in a scroll handler forces the whole list's style and layout each frame (about 60 ms on 60 people, 13 Dec 2026). */
  useEffect(() => {
    const root = scroller.current;
    const mark = topMark.current;
    if (!root || !mark || typeof IntersectionObserver === "undefined") return undefined;
    const watch = new IntersectionObserver(([entry]) => setScrolled(!entry!.isIntersecting), { root, threshold: 0 });
    watch.observe(mark);
    return () => watch.disconnect();
  }, []);
  const arrivedOutOfView = scrolled && people.arrived.size > 0;

  return (
    <section className="snc-feed" aria-label="People found">
      {toolbar && <div className="snc-feed-top">{toolbar}</div>}
      <div className="snc-feed-scroll" ref={scroller}>
        <div ref={topMark} className="snc-top-mark" aria-hidden="true" />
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

const FeedGroups = memo(function FeedGroups({ groups, fitOf, isNew, arrived, openId, mayDecide, keywords, filterTerms, onOpen, onShortlist, onReject, shortlistedList, onTakeBack }: FeedPeopleProps) {
  const still = useReducedMotion();
  /* The open person's card is kept in view as the arrow keys move down the list. */
  useEffect(() => {
    if (!openId) return;
    document.querySelector(`.snc-card[data-person="${CSS.escape(openId)}"]`)?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [openId, still]);

  /* While a row leaves (shortlisted, rejected) or arrives, the rows under it move every frame: for that moment only the
     rows in view are laid out (the rest wait, sized as last seen), so the gap closes smoothly instead of the whole list
     being laid out again on every frame. Set on the element, not through state, so nothing renders again for it. */
  const marker = useRef<HTMLSpanElement>(null);
  const shape = groups.map((g) => `${g.key}:${g.people.map((p) => p.id).join(",")}`).join("|");
  const lastShape = useRef(shape);
  useLayoutEffect(() => {
    if (lastShape.current === shape) return undefined;
    lastShape.current = shape;
    const scroller = marker.current?.closest(".snc-feed-scroll");
    if (!scroller) return undefined;
    scroller.classList.add("is-moving");
    const t = window.setTimeout(() => scroller.classList.remove("is-moving"), 1100);
    return () => window.clearTimeout(t);
  }, [shape]);

  /* How many rows are drawn: a screen first, then a batch per frame until the list is whole. The open person is always
     drawn, wherever they are. Rows drawn in this way appear without the arrival motion: they are not new, just late. */
  const total = groups.reduce((n, g) => n + g.people.length, 0);
  const [drawn, setDrawn] = useState(FIRST_DRAW);
  let openAt = -1;
  if (openId) {
    let i = 0;
    for (const g of groups) for (const p of g.people) { if (p.id === openId) openAt = i; i += 1; }
  }
  const limit = Math.max(drawn, openAt + 1);
  const drawnBefore = useRef(limit);
  const lateFrom = drawnBefore.current;
  useEffect(() => { drawnBefore.current = limit; });
  useEffect(() => {
    if (limit >= total) return undefined;
    let frame = 0;
    const t = window.setTimeout(() => {
      frame = requestAnimationFrame(() => startTransition(() => setDrawn((d) => Math.max(d, limit) + NEXT_DRAW)));
    }, 0);
    return () => { window.clearTimeout(t); cancelAnimationFrame(frame); };
  }, [limit, total]);
  let seen = 0;
  const visible = groups
    .map((g) => {
      const start = seen;
      seen += g.people.length;
      return { group: g, start, people: start >= limit ? [] : g.people.slice(0, limit - start) };
    })
    .filter((v) => v.people.length > 0);

  /* People who just arrived, in the order they are drawn: the stagger follows them, not their place in a group. */
  const arrivalOrder = new Map<string, number>();
  for (const group of groups) for (const person of group.people) if (arrived.has(person.id)) arrivalOrder.set(person.id, arrivalOrder.size);

  /* The list fades in as one piece when it first lands (in place of the shimmer), rather than snapping in; after that,
     only the rows that arrive or leave move. */
  return (
    <>
    <span ref={marker} hidden />
    <AnimatePresence>
      {visible.map(({ group, start, people }) => (
        <motion.section
          key={group.key}
          className="snc-group"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: still ? 0 : 0.24, ease: EASE }}
        >
          {group.title && <GroupTitle title={group.title} />}
          <ul className="snc-list">
            <AnimatePresence initial={false}>
              {people.map((person, i) => (
                <FeedRow
                  key={person.id}
                  late={start + i >= lateFrom && !arrived.has(person.id)}
                  person={person}
                  fitTone={fitOf(person).tone}
                  fitLabel={fitOf(person).label}
                  showFit={!group.namesFit}
                  isNew={isNew(person)}
                  arriving={arrived.has(person.id)}
                  active={person.id === openId}
                  mayDecide={mayDecide}
                  shortlisted={shortlistedList}
                  onTakeBack={onTakeBack}
                  keywords={keywords}
                  filterTerms={filterTerms}
                  delay={(arrivalOrder.get(person.id) ?? 0) * STAGGER_S}
                  still={Boolean(still)}
                  onOpen={onOpen}
                  onShortlist={onShortlist}
                  onReject={onReject}
                />
              ))}
            </AnimatePresence>
          </ul>
        </motion.section>
      ))}
    </AnimatePresence>
    </>
  );
});

type FeedRowProps = PersonCardProps & { delay: number; still: boolean; late?: boolean };

/**
 * One row with its arrival and leaving motion. Memoised on plain values, so opening someone or moving down the list
 * re-renders the two rows whose state changed, not all sixty with their motion wrappers (13 Dec 2026: ~30 ms a key press).
 */
const FeedRow = memo(function FeedRow({ delay, still, late, ...card }: FeedRowProps) {
  return (
    <motion.li
      /* The row's state on the list item itself, so the dividers next to it can follow it with plain classes (a
         :has() rule re-checks the whole list on every change). */
      className={`snc-item${card.isNew ? " is-unread" : ""}${card.active ? " is-active" : ""}`}
      initial={late ? false : { height: 0, opacity: 0, y: -16, scale: 0.98 }}
      animate={{ height: "auto", opacity: 1, y: 0, scale: 1 }}
      exit={still ? EXIT_STILL : EXIT}
      transition={still ? STILL : arrive(delay)}
    >
      <PersonCard {...card} />
    </motion.li>
  );
});

/**
 * A group's heading, set as a real subheading (owner, 13 Dec 2026): the name in the title's face, and how many as a
 * quieter figure beside it rather than run into the words with a dot ("Needs more evidence · 12").
 */
function GroupTitle({ title }: { title: string }) {
  const m = /^(.*) · (\d+)$/.exec(title);
  return (
    <h2 className="snc-batch">
      <span className="snc-batch-name">{m ? m[1] : title}</span>
      {m && <span className="snc-batch-n">{m[2]}</span>}
    </h2>
  );
}

const STILL = { duration: 0 } as const;
const EXIT_STILL = { height: 0, opacity: 0, transition: STILL } as const;
/* Leaving (shortlisted, rejected): the row fades and drifts a little to the right, then the gap closes on an in-out curve,
   so the rows below glide up from rest and settle, rather than jumping off the mark. */
const EXIT = {
  opacity: 0,
  x: 24,
  scale: 0.99,
  height: 0,
  transition: {
    opacity: { duration: 0.22, ease: EASE },
    x: { duration: 0.26, ease: EASE },
    scale: { duration: 0.26, ease: EASE },
    height: { duration: 0.38, ease: [0.45, 0, 0.2, 1], delay: 0.14 },
  },
} as const;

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
  } as const;
}
