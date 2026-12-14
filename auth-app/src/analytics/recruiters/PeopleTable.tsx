import { ArrowDown, ArrowUp, DownloadSimple } from "@phosphor-icons/react";
import { memo, useMemo, useState, type ReactNode } from "react";
import { nextSort, shapeRows, type SortState } from "../../analyticsKit";
import { simpleTable } from "../../analyticsView";
import type { PersonRowFull, TeamRow } from "../../api/analytics";
import { download, toCSV } from "../../exportTable";
import type { Cell } from "../../xlsx";
import { Btn } from "../Btn";
import { DASH, duration, fmt, joinedText, rateText, stepRatio } from "../format";
import { againstOwn } from "./rules";

/**
 * People, on Recruiters (plan 10.3 §2): one table in name order, four views (Outcomes, Outreach, Workload,
 * Follow-through). No bars down a column (that would make it a ranking); the one bar is "Looking after now", because
 * comparing the weight people carry is the point. A manager may sort any column; the page never opens sorted by
 * volume. A column whose figures an older server does not send is left out, never drawn as zeros.
 */

export type View = "outcomes" | "outreach" | "workload" | "follow";
export const VIEWS: ReadonlyArray<{ id: View; label: string }> = [
  { id: "outcomes", label: "Outcomes" },
  { id: "outreach", label: "Outreach" },
  { id: "workload", label: "Workload" },
  { id: "follow", label: "Follow-through" },
];
export const viewOf = (s: string): View => (VIEWS.some((v) => v.id === s) ? (s as View) : "outcomes");

type Col = {
  id: string;
  label: string;
  right?: boolean;
  cell: (p: PersonRowFull) => ReactNode;
  csv: (p: PersonRowFull) => Cell;
  sort: (p: PersonRowFull) => string | number;
  total?: (rows: readonly PersonRowFull[]) => ReactNode;
  /** Shown only when some row has the figure. */
  has?: (p: PersonRowFull) => boolean;
};

const sum = (rows: readonly PersonRowFull[], f: (p: PersonRowFull) => number) => rows.reduce((s, p) => s + f(p), 0);
/** A cell with nothing to show: the dash, with why on hover. */
export const Dash = ({ why }: { why: string }): JSX.Element => <span className="ax-dash" title={why}>{DASH}</span>;
const n = (v: number | undefined | null): ReactNode => (v === undefined || v === null ? <Dash why="Not counted yet" /> : fmt(v));
const answers = (p: PersonRowFull) => p.emails.replied + p.calls.connected;

function nameCol(): Col {
  return { id: "name", label: "Name", cell: (p) => p.name, csv: (p) => p.name, sort: (p) => p.name.toLowerCase() };
}

const count = (id: string, label: string, f: (p: PersonRowFull) => number | undefined, has?: (p: PersonRowFull) => boolean): Col => ({
  id, label, right: true, cell: (p) => n(f(p)), csv: (p) => f(p) ?? null, sort: (p) => f(p) ?? -1,
  total: (rows) => fmt(sum(rows, (p) => f(p) ?? 0)),
  ...(has ? { has } : {}),
});

export function columnsOf(view: View): Col[] {
  if (view === "outreach") {
    return [
      nameCol(),
      {
        id: "replied", label: "Emails replied to", right: true,
        cell: (p) => (p.emails.sent ? rateText(p.emails.reply) : <Dash why="No emails sent" />),
        csv: (p) => `${p.emails.replied} of ${p.emails.sent}`, sort: (p) => p.emails.replied,
        total: (rows) => `${fmt(sum(rows, (p) => p.emails.replied))} of ${fmt(sum(rows, (p) => p.emails.sent))}`,
      },
      {
        id: "spoke", label: "Calls picked up", right: true,
        cell: (p) => (p.calls.placed ? rateText(p.calls.connect) : <Dash why="No calls placed" />),
        csv: (p) => `${p.calls.connected} of ${p.calls.placed}`, sort: (p) => p.calls.connected,
        total: (rows) => `${fmt(sum(rows, (p) => p.calls.connected))} of ${fmt(sum(rows, (p) => p.calls.placed))}`,
      },
      count("conversations", "Conversations", (p) => p.conversations, (p) => p.conversations !== undefined),
      { id: "talk", label: "Talk time", right: true, cell: (p) => duration(p.calls.talkSeconds), csv: (p) => p.calls.talkSeconds, sort: (p) => p.calls.talkSeconds, total: (rows) => duration(sum(rows, (p) => p.calls.talkSeconds)) },
      {
        id: "per", label: "Answers per interview", right: true,
        cell: (p) => (p.moves.interviews > 0 && answers(p) > 0 ? stepRatio(answers(p), p.moves.interviews)!.replace("1 for every ", "") : <Dash why="Nobody moved to interview yet" />),
        csv: (p) => (p.moves.interviews > 0 ? Math.round((answers(p) / p.moves.interviews) * 10) / 10 : null),
        sort: (p) => (p.moves.interviews > 0 ? answers(p) / p.moves.interviews : Number.POSITIVE_INFINITY),
      },
    ];
  }
  if (view === "workload") {
    return [
      nameCol(),
      {
        id: "load", label: "Looking after now", right: true,
        cell: (p) => fmt(p.load.inProgress),
        csv: (p) => p.load.inProgress, sort: (p) => p.load.inProgress, total: (rows) => fmt(sum(rows, (p) => p.load.inProgress)),
      },
      {
        id: "stages", label: "By stage",
        cell: (p) => (p.loadByStage && p.load.inProgress > 0
          ? <span className="ax-muted">{fmt(p.loadByStage.shortlisted)} shortlisted · {fmt(p.loadByStage.outreach)} in outreach · {fmt(p.loadByStage.interviewing)} interviewing</span>
          : <Dash why="Nobody in progress" />),
        csv: (p) => (p.loadByStage ? `${p.loadByStage.shortlisted} / ${p.loadByStage.outreach} / ${p.loadByStage.interviewing}` : null),
        sort: (p) => p.load.inProgress,
        has: (p) => !!p.loadByStage,
      },
      count("waiting", "Waiting past a week", (p) => p.load.waiting),
      {
        id: "campaigns", label: "Campaigns", right: true,
        cell: (p) => (p.campaigns ? [p.campaigns.owned.length ? `${p.campaigns.owned.length} own` : null, p.campaigns.on.length ? `${p.campaigns.on.length} on` : null].filter(Boolean).join(", ") || <Dash why="Not on a campaign" /> : n(p.load.campaigns)),
        csv: (p) => p.load.campaigns, sort: (p) => p.load.campaigns,
      },
      count("unseen", "Not looked at", (p) => p.unseen ?? undefined, (p) => typeof p.unseen === "number"),
    ];
  }
  if (view === "follow") {
    return [
      nameCol(),
      count("due", "Tasks due", (p) => p.tasks.due),
      { id: "ontime", label: "Done on time", right: true, cell: (p) => (p.tasks.due ? `${fmt(p.tasks.onTime)} of ${fmt(p.tasks.due)}` : <Dash why="No tasks due" />), csv: (p) => p.tasks.onTime, sort: (p) => p.tasks.onTime, total: (rows) => `${fmt(sum(rows, (p) => p.tasks.onTime))} of ${fmt(sum(rows, (p) => p.tasks.due))}` },
      count("overdue", "Overdue now", (p) => p.tasks.overdue),
      count("unanswered", "Replies not answered", (p) => p.gaps?.unanswered, (p) => !!p.gaps),
      count("nofollow", "Emails with no follow-up", (p) => p.gaps?.noFollowUp, (p) => !!p.gaps),
    ];
  }
  return [
    nameCol(),
    count("shortlisted", "Shortlisted", (p) => p.moves.shortlisted),
    count("contacted", "Contacted", (p) => p.contacted, (p) => p.contacted !== undefined),
    count("interviews", "To interview", (p) => p.moves.interviews),
    count("offers", "Offers", (p) => p.offers, (p) => p.offers !== undefined),
    {
      id: "hires", label: "Hired", right: true,
      cell: (p) => (p.moves.hires > 0 ? <span className="ax-hired">{fmt(p.moves.hires)}</span> : "0"),
      csv: (p) => p.moves.hires, sort: (p) => p.moves.hires, total: (rows) => fmt(sum(rows, (p) => p.moves.hires)),
    },
    {
      id: "against", label: "Against before",
      cell: (p) => <span className="ax-muted">{p.former ? "Former member" : againstOwn(p, joinedText(p.joinedAt))}</span>,
      csv: (p) => (p.former ? "Former member" : againstOwn(p, joinedText(p.joinedAt))), sort: (p) => p.name.toLowerCase(),
    },
  ];
}

/** The columns a view shows for these rows: a figure no row has is left out. */
export const shownColumns = (view: View, rows: readonly PersonRowFull[]): Col[] =>
  columnsOf(view).filter((c) => !c.has || rows.some(c.has));

/** Whether a row has nothing in the period: drawn muted. */
export const isQuietRow = (p: PersonRowFull): boolean =>
  p.emails.sent + p.calls.placed + p.moves.shortlisted + p.moves.interviews + p.moves.hires === 0;

export function peopleCsv(view: View, rows: readonly PersonRowFull[]) {
  const cols = shownColumns(view, rows);
  return simpleTable(cols.map((c) => c.label), rows.map((p) => cols.map((c) => c.csv(p))));
}

const Row = memo(function Row({ p, cols, href }: { p: PersonRowFull; cols: readonly Col[]; href: string | null }) {
  return (
    <tr className={isQuietRow(p) ? "is-quiet" : undefined}>
      {cols.map((c, i) => (i === 0
        ? <th key={c.id} scope="row">{href ? <a className="ax-name" href={href}>{c.cell(p)}</a> : c.cell(p)}</th>
        : <td key={c.id} className={c.right ? "is-r" : undefined}>{c.cell(p)}</td>))}
    </tr>
  );
});

export function PeopleTable({ view, rows, teams, hrefOf, limit }: {
  view: View;
  rows: readonly PersonRowFull[];
  teams: readonly TeamRow[] | null;
  hrefOf: (p: PersonRowFull) => string | null;
  /** Rows shown before "View all"; the window shows the rest. */
  limit?: number;
}): JSX.Element {
  const cols = useMemo(() => shownColumns(view, rows), [view, rows]);
  const [sort, setSort] = useState<SortState>(null);
  const shaped = useMemo(() => shapeRows(rows, cols, "", sort, (p) => p.name), [rows, cols, sort]);
  const shown = limit ? shaped.slice(0, limit) : shaped;
  const label = VIEWS.find((v) => v.id === view)!.label;
  return (
    <div className="ax-people">
      <div className="an-scroll" role="region" aria-label={`People: ${label}`} tabIndex={0}>
        <table className="an-tbl ax-tbl">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.id} scope="col" className={c.right ? "is-r" : undefined} aria-sort={sort?.col === c.id ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                  <button type="button" onClick={() => setSort((s) => nextSort(cols, s, c.id))}>
                    {c.label}
                    {sort?.col === c.id && (sort.dir === "asc" ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          {view === "outcomes" && teams && teams.length > 0 && (
            <tbody className="ax-teams">
              {teams.map((t) => (
                <tr key={t.teamId}>
                  <th scope="row">{t.name} <span className="ax-muted">· {fmt(t.members)} {t.members === 1 ? "person" : "people"}</span></th>
                  {cols.slice(1).map((c) => (
                    <td key={c.id} className={c.right ? "is-r" : undefined}>
                      {c.id === "shortlisted" ? fmt(t.shortlisted) : c.id === "interviews" ? fmt(t.interviews) : c.id === "hires" ? fmt(t.hires) : ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          )}
          <tbody>
            {shown.map((p) => <Row key={p.userId ?? p.name} p={p} cols={cols} href={hrefOf(p)} />)}
          </tbody>
          {rows.length > 1 && (
            <tfoot>
              <tr>
                {cols.map((c, i) => (i === 0
                  ? <th key={c.id} scope="row">Team total</th>
                  : <td key={c.id} className={c.right ? "is-r" : undefined}>{c.total ? c.total(rows) : ""}</td>))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

export function CsvButton({ view, rows, file }: { view: View; rows: readonly PersonRowFull[]; file: string }): JSX.Element | null {
  if (rows.length === 0) return null;
  return <Btn icon={DownloadSimple} quiet onClick={() => download(toCSV(peopleCsv(view, rows)), "text/csv;charset=utf-8", file)}>Download CSV</Btn>;
}
