import type { Ladder } from "../api/analytics";
import { toRatio } from "../analyticsView";
import type { Step } from "./charts";
import { changeWords, fmt, pointsChange, rateText, showsPercent, stepRatio } from "./format";

/**
 * "From effort to outcome" (plan 10.3 §1, 11.3 #4): touches → answered → moved to interview → hired, with what each
 * step took in words ("1 for every 4 answers") and the same in the period before. The counts are context; the ratios
 * are the numbers a manager manages on. Shared by the hub, Recruiters and a person's page.
 */
export function ladderSteps(l: Ladder, opts: { touchWords?: string; open?: (step: keyof Ladder) => void } = {}): Step[] {
  const answerNow = toRatio(l.answered.n, l.touches.n);
  const answerBefore = toRatio(l.answered.prev, l.touches.prev);
  const was = (before: string | null) => (before ? `before: ${before}` : null);
  const on = (k: keyof Ladder) => (opts.open ? { onOpen: () => opts.open!(k) } : {});
  return [
    {
      id: "touches", value: l.touches.n, n: fmt(l.touches.n), label: l.touches.n === 1 ? "Touch" : "Touches",
      under: opts.touchWords ?? "emails and calls",
      before: l.touches.prev || l.touches.n ? changeWords(l.touches.n, l.touches.prev) : null,
      ...on("touches"),
    },
    {
      id: "answered", value: l.answered.n, n: fmt(l.answered.n), label: "Answered",
      under: l.touches.n > 0 ? `${rateText(answerNow)} touches` : null,
      before: pointsChange(answerNow, answerBefore) ?? (showsPercent(answerBefore) ? was(`${Math.round(answerBefore.rate!)}%`) : null),
      ...on("answered"),
    },
    {
      id: "interviews", value: l.interviews.n, n: fmt(l.interviews.n), label: "Moved to interview",
      under: stepRatio(l.answered.n, l.interviews.n, "answers"),
      before: was(stepRatio(l.answered.prev, l.interviews.prev)),
      ...on("interviews"),
    },
    {
      id: "hires", value: l.hires.n, n: fmt(l.hires.n), label: "Hired", accent: l.hires.n > 0,
      under: stepRatio(l.interviews.n, l.hires.n, "interviews"),
      before: was(stepRatio(l.interviews.prev, l.hires.prev)),
      ...on("hires"),
    },
  ];
}

/**
 * The one-line takeaway above the funnel, from the figures: where it is thinnest, in words a recruiter would use.
 * "37 of 118 touches were answered, and 1 in every 4 answers led to an interview."
 */
export function ladderTakeaway(l: Ladder): string {
  if (l.touches.n === 0) return "No emails or calls in this period yet.";
  const answered = `${fmt(l.answered.n)} of ${fmt(l.touches.n)} touches ${l.answered.n === 1 ? "was" : "were"} answered`;
  if (l.answered.n === 0 || l.interviews.n === 0) return `${answered}, and nobody has moved to interview yet.`;
  const per = fmt(Math.max(1, Math.round(l.answered.n / l.interviews.n)));
  const hired = l.hires.n > 0 ? ` ${fmt(l.hires.n)} ${l.hires.n === 1 ? "was" : "were"} hired.` : "";
  return `${answered}; 1 in every ${per} answers led to an interview.${hired}`;
}

/** "118 touches, 37 answered, 9 moved to interview and 3 hired." for a screen reader. */
export const ladderLabel = (l: Ladder): string =>
  `From effort to outcome: ${fmt(l.touches.n)} touches, ${fmt(l.answered.n)} answered, ${fmt(l.interviews.n)} moved to interview and ${fmt(l.hires.n)} hired.`;
