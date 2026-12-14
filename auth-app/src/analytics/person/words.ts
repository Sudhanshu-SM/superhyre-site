import type { ActivityKind, PersonAnalytics, WorkItem } from "../../api/analytics";
import { OUTCOME_LABEL } from "../../callsView";
import type { CallOutcome } from "../../api/calls";
import { count, duration, firstName, fmt, joinWords } from "../format";

/**
 * The words of a person's page (plan 11), pure so they are tested: the one sentence under the header, the line about
 * who they are, and each row of "What they worked on".
 */

/** "In the last 30 days Meera hired 2 people, moved 5 to interview and shortlisted 20." Wins first; a quiet period says so. */
export function personSentence(p: PersonAnalytics, opts: { mine: boolean; period: string; quietWords: string }): string {
  const m = p.stats.moves;
  const did = [
    m.hires > 0 ? `hired ${count(m.hires, "person", "people")}` : null,
    m.interviews > 0 ? `moved ${fmt(m.interviews)} to interview` : null,
    m.shortlisted > 0 ? `shortlisted ${fmt(m.shortlisted)}` : null,
  ].filter((x): x is string => !!x);
  if (did.length === 0) return `A quiet ${opts.quietWords} so far.`;
  return `${opts.period} ${opts.mine ? "you" : firstName(p.person.name)} ${joinWords(did)}.`;
}

const ROLE: Readonly<Record<string, string>> = { owner: "Owner", admin: "Admin", recruiter: "Recruiter", personal: "Recruiter" };

/** "Recruiter · on 3 campaigns · here since March". */
export function whoLine(p: PersonAnalytics, here: string | null): string {
  const on = p.campaigns.length;
  return [ROLE[p.person.role] ?? "Member", on > 0 ? `on ${count(on, "campaign")}` : null, here].filter(Boolean).join(" · ");
}

export const KIND_FILTERS: ReadonlyArray<{ id: "" | ActivityKind; label: string }> = [
  { id: "", label: "All" },
  { id: "call", label: "Calls" },
  { id: "emails", label: "Emails" },
  { id: "move", label: "Moves" },
  { id: "task", label: "Tasks" },
  { id: "meeting", label: "Meetings" },
];

const on = (c: string | null) => (c ? ` on ${c}` : "");
const with_ = (c: string | null) => (c ? ` (${c})` : "");

/** One work item as a sentence: "Called Asha Verma (Backend engineer), 9 minutes, connected." */
export function itemText(i: WorkItem, who: string = "Someone"): string {
  const name = i.name ?? who;
  switch (i.kind) {
    case "call": {
      const len = i.seconds && i.seconds >= 60 ? `${Math.round(i.seconds / 60)} minutes` : i.seconds ? duration(i.seconds) : null;
      const how = i.outcome ? (OUTCOME_LABEL[i.outcome as CallOutcome] ?? i.outcome).toLowerCase() : null;
      return `Called ${name}${with_(i.campaign)}${[len, how].filter(Boolean).map((x) => `, ${x}`).join("")}.`;
    }
    case "emails":
      return i.count > 1 ? `Sent ${fmt(i.count)} emails${on(i.campaign)}.` : `Emailed ${name}${with_(i.campaign)}.`;
    case "reply":
      return `Noted a reply from ${name}${with_(i.campaign)}.`;
    case "move":
      return i.to === "Hired" ? `Marked ${name} as hired${on(i.campaign)}.` : `Moved ${name} to ${i.to ?? "the next step"}${with_(i.campaign)}.`;
    case "shortlist":
      return i.count > 1 ? `Shortlisted ${fmt(i.count)} people${on(i.campaign)}.` : `Shortlisted ${name}${on(i.campaign)}.`;
    case "task":
      return `Did a task: ${i.title ?? "a task"}.`;
    case "meeting":
      return `Booked an interview with ${name}${i.startsAt ? ` for ${new Date(i.startsAt).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, ${new Date(i.startsAt).toTimeString().slice(0, 5)}` : ""}.`;
    case "note":
      return `Wrote a note on ${name}${with_(i.campaign)}.`;
    case "export":
      return i.count > 1 ? `Exported ${fmt(i.count)} people${on(i.campaign)}.` : `Exported a list${on(i.campaign)}.`;
  }
}

/** The waiting list's step in words. */
export const stageWords = (stage: string, step?: string | null): string =>
  step ?? (stage === "outreach" ? "in outreach" : stage === "interviewing" ? "interviewing" : stage === "shortlisted" ? "shortlisted" : stage);
