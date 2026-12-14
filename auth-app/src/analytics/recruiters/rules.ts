import type { PersonRowFull } from "../../api/analytics";
import { daysSince, firstName, fmt } from "../format";

/**
 * "Could use a hand" and "Good news" on Recruiters (plan 10.3 §4), worked out in the console from the people's rows. Pure,
 * so the rules are tested and listed in "How this is counted". Framed as where to help, shown to managers only, never
 * to the people named; at most four of each, in name order.
 *
 * The waiting count is the server's, so it already uses the workspace's thresholds.
 *
 * Could use a hand, the first rule that holds for a person:
 *   1. looking after more than twice the team's median load (and more than 5 people)
 *   2. 3 or more people waiting past the threshold
 *   3. 20 or more touches with an answered share under half the team's
 *   4. joined in the last 30 days with little so far (fewer than 3 people shortlisted)
 *
 * Good news, the first that holds:
 *   1. a first hire (hires now, none before)
 *   2. more moved to interview than in the period before
 *   3. a higher answered share than before, with 5 or more touches both times
 *   4. every task due done on time (3 or more due)
 */

export type Note = { id: string; userId: string; name: string; text: string };

export const HAND_RULES = [
  "Could use a hand: looking after more than twice the team's usual load; 3 or more people waiting past the threshold; 20 or more touches answered at under half the team's rate; joined in the last 30 days with little so far.",
  "Good news: a first hire; more moved to interview than the period before; answered more often than before; every task due done on time.",
] as const;

const median = (xs: readonly number[]): number => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

const touches = (p: PersonRowFull) => p.emails.sent + p.calls.placed;
const answered = (p: PersonRowFull) => p.emails.replied + p.calls.connected;
const share = (n: number, of: number) => (of > 0 ? n / of : 0);

export function couldUseAHand(people: readonly PersonRowFull[], now: Date = new Date()): Note[] {
  const live = people.filter((p) => !p.former);
  const load = median(live.map((p) => p.load.inProgress));
  const all = live.reduce((s, p) => s + touches(p), 0);
  const teamShare = share(live.reduce((s, p) => s + answered(p), 0), all);
  const out: Note[] = [];
  for (const p of [...live].sort((a, b) => a.name.localeCompare(b.name))) {
    const n = firstName(p.name);
    const id = p.userId ?? p.name;
    const joined = daysSince(p.joinedAt ?? null, now);
    let text: string | null = null;
    if (p.load.inProgress > 5 && load > 0 && p.load.inProgress > 2 * load) {
      text = `${n} is looking after ${fmt(p.load.inProgress)} people${p.load.waiting > 0 ? `; ${fmt(p.load.waiting)} ${p.load.waiting === 1 ? "has" : "have"} waited over a week` : ""}.`;
    } else if (p.load.waiting >= 3) {
      text = `${n} has ${fmt(p.load.waiting)} people waiting more than a week.`;
    } else if (touches(p) >= 20 && teamShare > 0 && share(answered(p), touches(p)) < teamShare / 2) {
      text = `${n}'s outreach is answered less often: ${fmt(answered(p))} of ${fmt(touches(p))}.`;
    } else if (joined !== null && joined <= 30 && p.moves.shortlisted < 3) {
      const people = p.load.inProgress;
      text = `${n} joined ${joined === 0 ? "today" : joined === 1 ? "yesterday" : `${joined} days ago`} and has ${people === 0 ? "nobody" : `${fmt(people)} ${people === 1 ? "person" : "people"}`} so far.`;
    }
    if (text) out.push({ id: `hand-${id}`, userId: id, name: p.name, text });
    if (out.length >= 4) break;
  }
  return out;
}

export function goodNews(people: readonly PersonRowFull[]): Note[] {
  const out: Note[] = [];
  for (const p of [...people].filter((x) => !x.former).sort((a, b) => a.name.localeCompare(b.name))) {
    const n = firstName(p.name);
    const id = p.userId ?? p.name;
    const prev = p.prev;
    const firstOn = p.campaigns?.owned.find((c) => (c.progress?.hired ?? 0) > 0)?.name;
    let text: string | null = null;
    if (p.moves.hires > 0 && prev && prev.hires === 0) {
      text = `${n}'s first hire${p.moves.hires > 1 ? "s" : ""}${firstOn ? ` on ${firstOn}` : ""}.`;
    } else if (prev && p.moves.interviews > prev.interviews) {
      const more = p.moves.interviews - prev.interviews;
      text = `${n} moved ${fmt(p.moves.interviews)} ${p.moves.interviews === 1 ? "person" : "people"} to interview, ${fmt(more)} more than the period before.`;
    } else if (prev && touches(p) >= 5 && prev.emailsSent + prev.callsPlaced >= 5
      && share(answered(p), touches(p)) > share(prev.replies, prev.emailsSent + prev.callsPlaced)) {
      text = `${n}'s outreach is answered more often: ${fmt(answered(p))} of ${fmt(touches(p))} now.`;
    } else if (p.tasks.due >= 3 && p.tasks.onTime === p.tasks.due) {
      text = `${n} did every task on time: ${fmt(p.tasks.onTime)} of ${fmt(p.tasks.due)}.`;
    }
    if (text) out.push({ id: `news-${id}`, userId: id, name: p.name, text });
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * The one phrase a person's Outcomes row says against their own period before: a first hire, else the largest rise,
 * else "joined 2 Dec" for someone new with nothing yet, else nothing.
 */
export function againstOwn(p: PersonRowFull, joinedWords: string | null): string {
  const prev = p.prev;
  if (!prev) return joinedWords ?? "";
  if (p.moves.hires > 0 && prev.hires === 0) return p.moves.hires === 1 ? "first hire" : "first hires";
  const rises: Array<[number, string, string]> = [
    [p.moves.hires - prev.hires, "hire", "hires"],
    [p.moves.interviews - prev.interviews, "interview", "interviews"],
    [p.moves.shortlisted - prev.shortlisted, "shortlisted", "shortlisted"],
  ];
  const best = rises.find(([d]) => d > 0);
  if (best) return `${fmt(best[0])} more ${best[0] === 1 ? best[1] : best[2]}`;
  const nothing = touches(p) + p.moves.shortlisted === 0;
  return nothing && joinedWords ? joinedWords : "";
}
