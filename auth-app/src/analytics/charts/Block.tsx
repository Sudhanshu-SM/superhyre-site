import { ArrowClockwise, Table as TableIcon } from "@phosphor-icons/react";
import { useEffect, useState, type ReactNode } from "react";
import { DataModal, type ModalCol } from "../../analyticsKit";
import { ShimmerRegion } from "../../components/Shimmer";
import { GhostChart, type GhostAction, type GhostKind } from "../../GhostChart";
import type { Table } from "../../xlsx";
import { Btn } from "../Btn";

/**
 * Block: the four states every chart part has (plan 5.6), at the same height in each so the page never jumps.
 *
 *   loading   nothing for 200 ms, then `skeleton` (the shimmer in the chart's own outline)
 *   dim       the last figures, at 60%, while the next question is read (no entrance animation)
 *   empty     a faint ghost of the chart with one sentence and, where it helps, one button
 *   failed    "Couldn't load calls." with Try again, inside the block; the other blocks stay
 *
 * `height` is the plot height of the part (120 for small multiples, 220 for a main chart), held in every state.
 */

export type Ghost = { kind: GhostKind; line: string; action?: GhostAction | null };
export type BlockState = { loading?: boolean; dim?: boolean; failed?: boolean; empty?: Ghost | null };

/** True once `on` has held for `ms`: a shimmer that would flash for a fast answer is never drawn. */
export function useAfter(on: boolean, ms = 200): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) {
      setLate(false);
      return;
    }
    const t = window.setTimeout(() => setLate(true), ms);
    return () => window.clearTimeout(t);
  }, [on, ms]);
  return late;
}

export function Block({ what, title, state, onRetry, skeleton, height, className, children }: {
  /** What a failure names: "calls", "the week by week". */
  what: string;
  /** The block's name, for the ghost. */
  title: string;
  state: BlockState;
  onRetry?: () => void;
  skeleton: ReactNode;
  height?: number;
  className?: string;
  children?: ReactNode;
}): JSX.Element {
  const late = useAfter(!!state.loading);
  const style = height ? { minHeight: height } : undefined;
  const cls = `axc-block${className ? ` ${className}` : ""}`;
  if (state.loading) {
    return <div className={cls} style={style}>{late ? <ShimmerRegion label={`Loading ${what}`}>{skeleton}</ShimmerRegion> : null}</div>;
  }
  if (state.failed) {
    return (
      <div className={`${cls} is-failed`} style={style} role="status">
        <p>Couldn&rsquo;t load {what}.</p>
        {onRetry && <Btn icon={ArrowClockwise} quiet onClick={onRetry}>Try again</Btn>}
      </div>
    );
  }
  if (state.empty) {
    return (
      <div className={`${cls} is-empty`} style={style}>
        <GhostChart kind={state.empty.kind} title={title} line={state.empty.line} action={state.empty.action ?? null} compact />
      </div>
    );
  }
  return <div className={`${cls}${state.dim ? " is-dim" : ""}`} style={style} aria-busy={state.dim || undefined}>{children}</div>;
}

/**
 * "View as table": every chart's text form (plan 17.2), in the existing window with search, sort and Download CSV.
 */
export function TableView<T>({ title, sub, rows, cols, rowKey, searchOf, tableOf, file, initialSort, label = "View as table" }: {
  title: string;
  sub?: string | null;
  rows: readonly T[];
  cols: ReadonlyArray<ModalCol<T>>;
  rowKey: (r: T) => string;
  searchOf: (r: T) => string;
  tableOf?: (rows: readonly T[]) => Table;
  file?: string;
  initialSort?: { col: string; dir: "asc" | "desc" };
  label?: string;
}): JSX.Element | null {
  const [open, setOpen] = useState(false);
  if (rows.length === 0) return null;
  return (
    <>
      <Btn icon={TableIcon} quiet onClick={() => setOpen(true)} label={`${label}: ${title}`}>{label}</Btn>
      <DataModal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        sub={sub ?? null}
        rows={rows}
        cols={cols}
        rowKey={rowKey}
        searchOf={searchOf}
        tableOf={tableOf}
        file={file}
        initialSort={initialSort}
      />
    </>
  );
}
