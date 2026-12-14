import type { PersonRowFull } from "../../api/analytics";
import { fmt } from "../format";
import { Card, Kpis, pctOf, Table, Two, Who, type Column } from "../kit";

/**
 * Recruiters (owner, 14 Dec 2026: "make it a table with rows with important info; when clicked it should show the
 * recruiter's page with all the details"). Five big numbers for the team, then one clean table: a row a person, the
 * figures that matter (sourced, shortlisted, emails and calls with what was answered, interviews, hires, what they
 * carry now), sortable, the team's total at the foot. A row opens that person's page.
 */

const ROLE: Readonly<Record<string, string>> = { owner: "Owner", admin: "Admin", recruiter: "Recruiter" };

export function TeamTable({ people, hrefOf }: { people: readonly PersonRowFull[]; hrefOf: (p: PersonRowFull) => string | null }): JSX.Element {
  const sum = (f: (p: PersonRowFull) => number) => people.reduce((t, p) => t + f(p), 0);
  const active = people.filter((p) => p.active !== false && (p.sourced ?? 0) + p.emails.sent + p.calls.placed + p.moves.shortlisted > 0);
  const reach = (p: PersonRowFull) => p.emails.sent + p.calls.placed;
  const reachPrev = (p: PersonRowFull) => (p.prev?.emailsSent ?? 0) + (p.prev?.callsPlaced ?? 0);
  const columns = teamColumns(people, hrefOf, "full");

  return (
    <div className="ak">
      <Kpis items={[
        { label: "Active recruiters", value: active.length, of: people.length, note: "did any work in the period" },
        { label: "People sourced", value: sum((p) => p.sourced ?? 0), prev: sum((p) => p.sourcedPrev ?? 0), pct: true, note: `${fmt(sum((p) => p.moves.shortlisted))} shortlisted` },
        { label: "Reached out", value: sum(reach), prev: sum(reachPrev), pct: true, note: `${fmt(sum((p) => p.emails.sent))} emails, ${fmt(sum((p) => p.calls.placed))} calls` },
        { label: "Moved to interview", value: sum((p) => p.moves.interviews), prev: sum((p) => p.prev?.interviews ?? 0) },
        { label: "Hired", value: sum((p) => p.moves.hires), prev: sum((p) => p.prev?.hires ?? 0) },
      ]} />
      <Card title="Everyone" flush bare>
        <Table
          label="Every recruiter's work in the period"
          rows={people}
          columns={columns}
          rowKey={(p) => p.userId ?? p.name}
          hrefOf={hrefOf}
          initialSort={{ id: "sourced", dir: "desc" }}
          foot={people.length > 1}
          empty="Nobody on the team yet."
        />
      </Card>
    </div>
  );
}

/**
 * The recruiters table's columns, one set for every page that lists the team: `brief` on the Analytics page, `full`
 * on Recruiters. Same names, order and widths.
 */
export function teamColumns(people: readonly PersonRowFull[], hrefOf: (p: PersonRowFull) => string | null, set: "brief" | "full"): Array<Column<PersonRowFull>> {
  const sum = (f: (p: PersonRowFull) => number) => people.reduce((t, p) => t + f(p), 0);
  const reach = (p: PersonRowFull) => p.emails.sent + p.calls.placed;
  const ans = (p: PersonRowFull) => p.emails.replied + p.calls.connected;
  const name: Column<PersonRowFull> = {
    id: "name", label: "Recruiter", sort: (p) => p.name, foot: "Team",
    cell: (p) => {
      const n = (p.campaigns?.owned.length ?? 0) + (p.campaigns?.on.length ?? 0) || p.load.campaigns;
      return <Who name={p.name} href={hrefOf(p)} sub={`${p.role ? `${ROLE[p.role] ?? p.role} · ` : ""}${n} ${n === 1 ? "campaign" : "campaigns"}`} />;
    },
  };
  const plain = (id: string, label: string, k: (p: PersonRowFull) => number, quietZero = false): Column<PersonRowFull> => ({
    id, label, num: true, sort: k, foot: fmt(sum(k)),
    cell: (p) => <span className={quietZero && !k(p) ? "is-muted" : undefined}>{fmt(k(p))}</span>,
  });
  const answered: Column<PersonRowFull> = {
    id: "answered", label: "Answered", num: true, sort: (p) => (reach(p) ? ans(p) / reach(p) : -1),
    cell: (p) => <span className={reach(p) ? undefined : "is-muted"}>{pctOf(ans(p), reach(p), 5)}</span>,
    foot: pctOf(sum(ans), sum(reach), 5),
  };
  if (set === "brief") {
    return [
      name, plain("sourced", "Sourced", (p) => p.sourced ?? 0), plain("short", "Shortlisted", (p) => p.moves.shortlisted),
      plain("reach", "Reached out", reach), answered, plain("interviews", "Interviews", (p) => p.moves.interviews), plain("hires", "Hires", (p) => p.moves.hires, true),
    ];
  }
  return [
    name,
    {
      id: "sourced", label: "Sourced", num: true, sort: (p) => p.sourced ?? 0,
      cell: (p) => <Two n={p.sourced ?? 0} sub={deltaWords(p.sourced ?? 0, p.sourcedPrev)} tone={(p.sourced ?? 0) > (p.sourcedPrev ?? 0) ? "good" : undefined} />,
      foot: fmt(sum((p) => p.sourced ?? 0)),
    },
    plain("short", "Shortlisted", (p) => p.moves.shortlisted),
    { id: "emails", label: "Emails", num: true, sort: (p) => p.emails.sent, cell: (p) => <Two n={p.emails.sent} sub={p.emails.sent ? `${fmt(p.emails.replied)} replied` : undefined} />, foot: fmt(sum((p) => p.emails.sent)) },
    { id: "calls", label: "Calls", num: true, sort: (p) => p.calls.placed, cell: (p) => <Two n={p.calls.placed} sub={p.calls.placed ? `${fmt(p.calls.connected)} picked up` : undefined} />, foot: fmt(sum((p) => p.calls.placed)) },
    answered,
    plain("interviews", "Interviews", (p) => p.moves.interviews),
    plain("hires", "Hires", (p) => p.moves.hires, true),
    {
      id: "load", label: "In progress", num: true, sort: (p) => p.load.inProgress,
      cell: (p) => <Two n={p.load.inProgress} sub={p.load.waiting ? `${fmt(p.load.waiting)} waiting` : undefined} tone={p.load.waiting ? "warn" : undefined} />,
      foot: fmt(sum((p) => p.load.inProgress)),
    },
  ];
}

const deltaWords = (n: number, prev: number | undefined): string | undefined => {
  if (prev === undefined) return undefined;
  const d = n - prev;
  return d === 0 ? "same as before" : `${d > 0 ? "+" : "−"}${fmt(Math.abs(d))} on before`;
};
