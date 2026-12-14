import type { Thresholds } from "../api/analytics";

/**
 * The glossary (docs/plans/analytics-section.md, 14): one definition for every number the Analytics section shows. The
 * server keeps the same ids (modules/analytics/terms.ts). A page labels its figures from here and lists the terms it
 * shows in "How this is counted", so a label and its definition can never disagree, and a test fails when a page
 * names a term that is not in this table.
 *
 * Definitions that depend on a threshold (quiet after 7 days, a conversation from 60 seconds) are written from the
 * thresholds the server sent with the numbers, so the text says what the numbers were counted with.
 */

export const DEFAULT_THRESHOLDS: Thresholds = {
  waitingDays: { shortlisted: 7, outreach: 7, interviewing: 14 },
  quietDays: 7,
  thinPerHire: 3,
  longOpenDays: 60,
  followUpDays: 4,
  unansweredDays: 2,
  conversationSeconds: 60,
  smallN: 5,
  minMedian: 3,
};

type Term = { label: string; define: (t: Thresholds) => string };
const plain = (label: string, text: string): Term => ({ label, define: () => text });

export const TERMS = {
  activeCampaigns: plain("Active", "Campaigns that are open and not archived."),
  planned: plain("planned", "The hires the open campaigns are aiming for: the sum of their targets."),
  hires: plain("Hired", "People at Hired now whose latest move into Hired is in the period. Moved back out is not a hire."),
  interviews: plain("Moved to interview", "People who entered Interviewing in the period, once each. An interview is only called booked when a meeting was."),
  meetingsBooked: plain("Interviews booked", "Meetings that start in the period and were not cancelled."),
  offers: plain("Offers", "People who reached the offer step in the period."),
  offerAcceptance: plain("Offers taken", "Hired, out of hired and rejected after an offer."),
  shortlisted: plain("Shortlisted", "People added to a campaign's shortlist in the period."),
  contacted: plain("Contacted", "People who entered Outreach, or were first emailed or called, in the period."),
  replies: plain("Replies", "People with a reply noted on an email sent to them. The numbers are as complete as the noting."),
  rejected: plain("Rejected", "People moved to Rejected in the period."),
  funnel: plain("Where people drop", "People added in the period, followed to today, counted at each step they reached."),
  stepRate: plain("share of the step before", "This step's count over the step before it."),
  stepRatio: plain("1 for every N", "The step before over this step: how many it takes for one of the next."),
  stageTime: plain("Time in a stage", "The usual days between entering and leaving a stage, for stays that ended in the period."),
  timeToFirstShortlist: plain("First shortlist", "Days from a campaign opening to its first person shortlisted."),
  timeToFirstContact: plain("First contact", "Days from a person being shortlisted to their first email or call."),
  timeToFirstSubmission: plain("First sent to client", "Days from opening to the first person moved into the client's column."),
  daysToFirstHire: plain("First hire", "Days from a campaign opening to its first hire."),
  daysToFill: plain("Filled", "Days from opening to the day hires reached the target."),
  timeToHire: plain("Shortlist to hired", "The usual days from being added to a campaign to being hired, for hires in the period."),
  daysOpen: plain("Open", "Days since the campaign opened (to the day it closed, for a closed one)."),
  quiet: { label: "Quiet for N days", define: (t) => `An open campaign with no move, email, call or search for ${t.quietDays} days or more.` },
  thin: { label: "Thin", define: (t) => `Fewer than ${t.thinPerHire} people in progress for each hire still to make, open more than 14 days.` },
  health: plain("Health", "The first of Filled, Not started, Nobody contacted yet, Quiet, Thin, Open long with no hire, or Moving that applies."),
  inProgress: plain("In progress", "People at Shortlisted, Outreach or Interviewing now."),
  load: plain("Looking after", "The people a person looks after on open campaigns, now."),
  waiting: {
    label: "Waiting more than a week",
    define: (t) => `People in progress longer than ${t.waitingDays.shortlisted} days shortlisted, ${t.waitingDays.outreach} in outreach or ${t.waitingDays.interviewing} interviewing.`,
  },
  clientVerdict: plain("Approved or declined by the client", "The client's latest verdict on a person shown to them, given in the period."),
  sentToClient: plain("Sent to client", "People moved into a campaign's client column in the period."),
  found: plain("People found", "People a search turned up for a campaign for the first time in the period."),
  source: plain("Source", "Where a person came from: our DB, DB-1, DB-2, the extension, a form, added by hand, imported or referred."),
  decided: plain("Decided", "Found people who have been shortlisted or rejected."),
  unseen: plain("Not looked at yet", "Found people with no decision whom nobody has opened."),
  shortlistRate: plain("Shortlisted (as a share)", "Shortlisted out of decided, for people found in the period."),
  rejectReason: plain("Why not shortlisted", "The reason chosen when someone found was rejected."),
  fit: plain("Fit", "The A, B or C the scoring gave a found person."),
  fitOverride: plain("Fit changed by hand", "People whose fit a person set differently from the scoring."),
  automated: plain("Automated search", "Found by a search no person started: the daily search and the company walk."),
  bought: plain("Profiles bought", "Profiles paid for from DB-1 and DB-2."),
  contactFound: plain("Phone or email found", "Lookups in the period that returned one."),
  touches: plain("Touches", "Emails sent, calls placed and WhatsApp messages sent."),
  answered: plain("Answered", "Touches sent in the period that got an answer: a reply noted, a connected call, a WhatsApp reply."),
  answerRate: plain("Answered (as a share)", "Answered out of touches."),
  replyRate: plain("Replies (as a share)", "Emails sent in the period with a reply noted, out of emails sent."),
  touchNumber: plain("First email, follow-ups", "An email's place among the emails sent in its thread."),
  timeToFirstReply: plain("First reply usually", "The usual hours from an email being sent to its reply being noted."),
  replyDelay: plain("Same day, next day", "Replies grouped by how long they took."),
  awaitingReply: plain("Waiting for a reply", "Emails sent with nothing noted yet."),
  followUpGap: {
    label: "No follow-up",
    define: (t) => `An email sent ${t.followUpDays} or more days ago with no reply and no later email, to a person still in outreach.`,
  },
  bounced: plain("Could not be delivered", "Emails marked as bounced."),
  callsPlaced: plain("Calls placed", "Calls a person placed or logged in the period, by the call's start time."),
  callOutcome: plain("How the call went", "Connected, no answer, voicemail, call back or not interested: what was chosen, or what the dialler said."),
  connectRate: plain("Spoke to", "Connected calls out of calls placed."),
  conversations: { label: "Conversations", define: (t) => `Connected calls of ${t.conversationSeconds} seconds or more.` },
  talkTime: plain("Talk time", "The length of connected calls, added up."),
  taskOnTime: plain("Done on time", "Tasks due in the period that were done by the time they were due, out of tasks due."),
  overdueTask: plain("Overdue", "Open tasks past their due time, now."),
  activeMember: plain("Active", "A member with at least one email, call or move of their own in the period."),
  typical: { label: "Team typical", define: () => "The middle value of the other active members, shown only to the person themselves and only with 3 or more others." },
} as const satisfies Record<string, Term>;

export type TermId = keyof typeof TERMS;
export const TERM_IDS = Object.keys(TERMS) as TermId[];

/** The rules that hold for every term, said once at the top of "How this is counted". */
export function rules(t: Thresholds = DEFAULT_THRESHOLDS): string[] {
  return [
    "A period is whole days in your time zone, ending today; before is the same number of days just before it.",
    "A person's numbers count what they did themselves. What the agent and automated search did is counted to nobody, so people's numbers can add up to less than a campaign's.",
    `A share is shown as a percentage only when ${t.smallN} or more are behind it; under that it is a count, like 2 of 4.`,
    `A usual value (the middle one) is shown only with ${t.minMedian} or more behind it.`,
  ];
}

export const label = (id: TermId): string => TERMS[id].label;

/** "Label: definition" for each term, in the order given, for a page's "How this is counted". */
export function howCounted(ids: readonly TermId[], t: Thresholds | null = null): Array<{ id: TermId; label: string; text: string }> {
  const th = t ?? DEFAULT_THRESHOLDS;
  return [...new Set(ids)].map((id) => ({ id, label: TERMS[id].label, text: TERMS[id].define(th) }));
}
