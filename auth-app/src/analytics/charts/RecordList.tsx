import { ArrowsOutSimple, CaretDown } from "@phosphor-icons/react";
import { memo, type ReactNode } from "react";
import { Shimmer } from "../../components/Shimmer";
import { fmt } from "../../analyticsView";
import { Btn } from "../Btn";

/**
 * RecordList: the rows behind a figure (calls, emails, moves): each row a whole-row button, newest first, a few shown
 * and then "View all" (plan 12.4, 17.2). Cursor-paged: `more` and `onMore` fetch the next page. Rows are memoised, so a
 * page of 50 more does not redraw the 50 before it.
 */

export type RecordListProps<R> = {
  rows: readonly R[];
  rowKey: (r: R) => string;
  /** The row's cells, laid out by the list's grid (`cols`, a CSS grid-template-columns). */
  cells: (r: R) => ReactNode;
  cols: string;
  /** What the row opens; absent, the row is plain text. */
  onOpen?: (r: R) => void;
  hrefOf?: (r: R) => string | null;
  /** The accessible name of a row's button. */
  labelOf: (r: R) => string;
  label: string;
  /** How many show before "View all". */
  shown?: number;
  /** The whole count, when the server knows it. */
  total?: number | null;
  onViewAll?: () => void;
  more?: boolean;
  onMore?: () => void;
  loading?: boolean;
  /** Under the list: "A row opens the call…". */
  foot?: string | null;
};

const Row = memo(function Row({ cells, open, href, label, cols }: {
  cells: ReactNode; open: (() => void) | null; href: string | null; label: string; cols: string;
}) {
  const style = { gridTemplateColumns: cols };
  if (href) return <li><a className="axc-rec" href={href} aria-label={label} style={style}>{cells}</a></li>;
  if (open) return <li><button type="button" className="axc-rec" onClick={open} aria-label={label} style={style}>{cells}</button></li>;
  return <li><div className="axc-rec is-static" style={style}>{cells}</div></li>;
});

export function RecordList<R>({
  rows, rowKey, cells, cols, onOpen, hrefOf, labelOf, label, shown, total, onViewAll, more, onMore, loading, foot,
}: RecordListProps<R>): JSX.Element {
  const visible = shown !== undefined ? rows.slice(0, shown) : rows;
  const all = total ?? rows.length;
  return (
    <div className="axc-recs">
      <ul aria-label={label}>
        {visible.map((r) => (
          <Row
            key={rowKey(r)}
            cells={cells(r)}
            open={onOpen ? () => onOpen(r) : null}
            href={hrefOf ? hrefOf(r) : null}
            label={labelOf(r)}
            cols={cols}
          />
        ))}
      </ul>
      {loading && <div className="axc-recs-wait" aria-hidden="true"><Shimmer h={36} /><Shimmer h={36} /></div>}
      {(foot || (onViewAll && all > visible.length) || (shown === undefined && more && onMore)) && (
        <div className="axc-recs-foot">
          {foot && <p>{foot}</p>}
          <span className="axc-recs-act">
            {shown === undefined && more && onMore && <Btn icon={CaretDown} quiet onClick={onMore}>Show more</Btn>}
            {onViewAll && all > visible.length && <Btn icon={ArrowsOutSimple} quiet onClick={onViewAll}>View all {fmt(all)}</Btn>}
          </span>
        </div>
      )}
    </div>
  );
}
