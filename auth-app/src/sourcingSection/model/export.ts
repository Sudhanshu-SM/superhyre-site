import type { Table } from "../../exportTable";
import { slug, ymd } from "../../exportTable";
import type { Candidate, Verdict } from "../../sourcing";
import { fitLabelOf, type ShowState } from "./feed";

/**
 * The people on screen as a file: exactly the list the feed shows (its tab, its search, "new" only, its order), one row
 * each, in that order. Contact details are not here: a found person's email or number is bought on the shortlist, and the
 * Shortlisted page's own export carries them.
 */

const STATUS: Readonly<Record<Verdict, string>> = { shortlisted: "Shortlisted", rejected: "Rejected" };

function currentRole(c: Candidate): { title: string; company: string } {
  const g = c.glance?.jobs.find((j) => j.current) ?? c.glance?.jobs[0];
  if (g) return { title: g.title, company: g.company };
  const job = c.jobs[0];
  if (job) return { title: job.roles[0]?.title ?? "", company: job.org.name };
  return { title: "", company: c.current?.name ?? "" };
}

function previousRole(c: Candidate): string {
  const g = c.glance?.jobs.filter((j) => !j.current)[0];
  if (g) return [g.title, g.company].filter(Boolean).join(" at ");
  const job = c.jobs[1];
  return job ? [job.roles[0]?.title, job.org.name].filter(Boolean).join(" at ") : "";
}

function mustLine(c: Candidate): string {
  const musts = (c.result?.requirements ?? []).filter((r) => r.importance === "knockout" || r.importance === "must");
  if (!musts.length) return "";
  return `${musts.filter((r) => r.verdict === "met").length} of ${musts.length}`;
}

const skillsOf = (c: Candidate): string => {
  const all = c.glance?.skills?.length ? c.glance.skills : Object.values(c.skills ?? {}).flat();
  return [...new Set(all)].slice(0, 12).join(", ");
};

export const VIEW_HEADERS = [
  "#", "Name", "Headline", "Current title", "Current company", "Previous role", "Location", "Years of experience",
  "Fit", "Score", "Must-haves met", "Read", "Key skills", "Status", "Found on", "Found by", "LinkedIn",
] as const;

export function viewTable(people: readonly Candidate[], decisions: Readonly<Record<string, Verdict>>): Table & { wrap: boolean[] } {
  const rows = people.map((c, i): Array<string | number> => {
    const now = currentRole(c);
    return [
      i + 1,
      c.name,
      c.headline,
      now.title,
      now.company,
      previousRole(c),
      c.location,
      c.totalYears > 0 ? Math.round(c.totalYears * 10) / 10 : "",
      c.scored === false ? "Not judged yet" : fitLabelOf(c),
      c.result?.score != null ? Math.round(c.result.score) : "",
      mustLine(c),
      c.summary,
      skillsOf(c),
      decisions[c.id] ? STATUS[decisions[c.id]!] : "To review",
      c.foundAt ? ymd(new Date(c.foundAt)) : "",
      c.foundVia ? "Automated search" : "A search",
      c.linkedinUrl ?? "",
    ];
  });
  const widths = VIEW_HEADERS.map((h) => (h === "#" ? 5 : h === "Read" || h === "Headline" ? 48 : h === "LinkedIn" || h === "Key skills" ? 36 : h === "Name" || h.startsWith("Current") || h === "Previous role" || h === "Location" ? 24 : 14));
  return { name: "People", headers: [...VIEW_HEADERS], rows, widths, wrap: VIEW_HEADERS.map((h) => h === "Read" || h === "Headline") };
}

/** "content-marketing-associate-shortlisted-2026-12-14.csv": the campaign, what was on screen, the day. */
export function viewFileName(campaign: string, show: ShowState, ext: "csv" | "xlsx", now = new Date()): string {
  const what = show.list === "shortlisted" ? "shortlisted" : [show.fit === "all" ? "people" : `${show.fit}-fit`, show.newOnly ? "new" : ""].filter(Boolean).join("-");
  return `${slug(campaign)}-${what}-${ymd(now)}.${ext}`;
}
