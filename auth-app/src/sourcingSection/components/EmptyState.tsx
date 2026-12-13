import { motion, useReducedMotion } from "motion/react";
import { EmptyArt } from "../../EmptyArt";
import { Loader } from "../../components/Loader";
import type { EmptyAction, EmptyKind } from "../model/emptyState";
import { EMPTY_COPY } from "../model/emptyState";
import { SkeletonList } from "./CardSkeleton";

const EASE = [0.23, 1, 0.32, 1] as const;

/**
 * The feed with nobody in it: the console's illustration for the state, one sentence and what to do next (the first
 * action is the primary one). The picture settles in and then floats very gently; the words follow it in.
 *
 * A search with nobody found yet is a wait, not an empty page: it shows the console's loader (never artwork, the owner's
 * rule for loaders) and cards on their way, which the people found replace one by one.
 */
export function EmptyState({ kind, onAction, busy = false }: { kind: EmptyKind; onAction: (action: EmptyAction) => void; busy?: boolean }) {
  const still = useReducedMotion();
  const copy = EMPTY_COPY[kind];

  if (kind === "searching") {
    return (
      <section className="snc-waiting" aria-live="polite">
        <p className="snc-batch snc-incoming-line">
          <Loader size="sm" />
          {copy.title}…
        </p>
        <SkeletonList count={5} label={copy.title} />
      </section>
    );
  }

  const enter = (delay: number) =>
    still
      ? {}
      : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.42, ease: EASE, delay } };

  return (
    <section key={kind} className={`snc-empty is-${kind}`} aria-live="polite">
      {copy.art && (
        <motion.div
          className="snc-empty-art"
          {...(still ? {} : { initial: { opacity: 0, y: 14, scale: 0.94 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0.6, ease: EASE } })}
        >
          <EmptyArt name={copy.art.name} size={copy.art.size} />
        </motion.div>
      )}
      <motion.h2 className="snc-empty-title" {...enter(0.08)}>
        {copy.title}
      </motion.h2>
      <motion.p className="snc-empty-line" {...enter(0.14)}>
        {copy.line}
      </motion.p>
      {copy.actions.length > 0 && (
        <motion.div className="snc-empty-acts" {...enter(0.2)}>
          {copy.actions.map(([action, words], i) => (
            <button key={action} type="button" className={`snc-btn${i === 0 ? " is-primary" : ""} is-lg`} disabled={busy} onClick={() => onAction(action)}>
              {words}
            </button>
          ))}
        </motion.div>
      )}
    </section>
  );
}
