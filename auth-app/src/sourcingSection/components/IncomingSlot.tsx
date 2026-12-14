import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Loader } from "../../components/Loader";
import { CardSkeleton } from "./CardSkeleton";

const EASE = [0.23, 1, 0.32, 1] as const;

/**
 * The top of the feed while a search runs and people are already listed: the console's loader, a line saying so and one
 * card on its way. The people found drop in just below it; when the search ends the slot folds away.
 */
export function IncomingSlot({ line }: {
  /** What is looking, in words ("Looking for up to 10 more people…"); null when nothing is. */
  line: string | null;
}) {
  const still = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {line && (
        <motion.div
          key="incoming"
          className="snc-incoming"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={still ? { duration: 0 } : { height: { duration: 0.38, ease: EASE }, opacity: { duration: 0.24, ease: EASE } }}
        >
          <p className="snc-batch snc-incoming-line" role="status">
            <Loader size="sm" />
            {line}
          </p>
          <div className="snc-item">
            <CardSkeleton />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
