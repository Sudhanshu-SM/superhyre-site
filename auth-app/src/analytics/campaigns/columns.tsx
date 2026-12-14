import type { CampaignStats } from "../../api/analytics";
import { fmt } from "../format";
import { Meter, Named, Two, type Column } from "../kit";

/**
 * The campaigns table's columns, one set for every page that lists campaigns: `brief` on the Analytics page (name,
 * owner, the three numbers that matter, hired against plan), `full` on Campaigns (every step and how long it has been
 * open). Same names, same order, same widths, so the two read as one table.
 */

const ago = (iso: string | null): string => {
  if (!iso) return "no activity yet";
  const d = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86_400_000));
  return d === 0 ? "active today" : d === 1 ? "active yesterday" : `last active ${d} days ago`;
};

export function campaignColumns(rows: readonly CampaignStats[], hrefOf: (c: CampaignStats) => string, set: "brief" | "full"): Array<Column<CampaignStats>> {
  const sum = (k: (c: CampaignStats) => number) => fmt(rows.reduce((t, c) => t + k(c), 0));
  const name: Column<CampaignStats> = {
    id: "name", label: "Campaign", sort: (c) => c.name, foot: "Total",
    cell: (c) => (
      <Named
        name={c.name}
        href={hrefOf(c)}
        sub={[c.client, c.quiet ? `quiet for ${c.quietDays ?? 7} days` : c.status === "closed" ? "closed" : null].filter(Boolean).join(" · ") || undefined}
        tone={c.quiet ? "warn" : undefined}
      />
    ),
  };
  const owner: Column<CampaignStats> = { id: "owner", label: "Owner", width: 160, sort: (c) => c.ownerName ?? "", cell: (c) => <span className={c.ownerName ? "ak-quiet" : "is-muted"}>{c.ownerName ?? "Nobody"}</span> };
  const n = (id: string, label: string, k: (c: CampaignStats) => number): Column<CampaignStats> => ({ id, label, num: true, sort: k, cell: (c) => fmt(k(c)), foot: sum(k) });
  const hired: Column<CampaignStats> = {
    id: "hired", label: "Hired", num: true, width: 132, sort: (c) => c.progress.share,
    cell: (c) => <Meter n={c.progress.hired} of={c.progress.target} />,
    foot: `${sum((c) => c.progress.hired)}/${sum((c) => c.progress.target)}`,
  };
  if (set === "brief") {
    return [name, owner, n("found", "Found", (c) => c.found), n("short", "Shortlisted", (c) => c.shortlisted), n("int", "Interviews", (c) => c.interviewed), hired];
  }
  return [
    name, owner,
    n("found", "Found", (c) => c.found), n("short", "Shortlisted", (c) => c.shortlisted), n("contacted", "Contacted", (c) => c.contacted),
    n("replied", "Replied", (c) => c.replied), n("int", "Interviews", (c) => c.interviewed), hired,
    { id: "open", label: "Open", num: true, width: 176, sort: (c) => c.daysOpen, cell: (c) => <Two n={`${fmt(c.daysOpen)} days`} sub={c.status === "closed" ? "closed" : ago(c.lastActivityAt)} tone={c.quiet ? "warn" : undefined} /> },
  ];
}
