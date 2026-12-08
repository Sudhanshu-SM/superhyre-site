import { Check, LinkedinLogo, Minus, Robot, Sparkle } from "@phosphor-icons/react";
import { Verdicts } from "./CandidateBits";
import { plainText } from "./displayText";
import { displayFrom } from "./matchResult";
import { Face, requirementLabel } from "./Sourcing";
import type { Candidate, Verdict } from "./sourcing";

/**
 * One person on the Sourced page (7 Dec: the owner found the two-column card hard to read). A list row, read left to right:
 *
 *   face | name, New, LinkedIn                                   | fit ring and its word
 *        | role at company · place · years                       | Reject  Shortlist
 *        | the AI's one line on why
 *        | each requirement as a small chip with its mark  ·  "Found by automated search"
 *
 * The score is a ring, so the best fits can be seen down the list at a glance; the worry, the evidence and the history are in
 * the profile the row opens. The chat keeps its own cards (CandidateCard).
 */

type Tone = "strong" | "good" | "partial" | "needs_evidence" | "ruled_out" | "not_scored";

const toneOf = (c: Candidate): Tone => {
  const r = c.result;
  if (!r) return "not_scored";
  return ((r.display ?? displayFrom(r.status, r.tier)).tone as Tone) ?? "not_scored";
};

/** The score as a ring: the share of the circle is the score; no number when there is no valid score. */
export function FitRing({ score, tone, size = 44 }: { score: number | null; tone: Tone; size?: number }) {
  const r = (size - 6) / 2;
  const len = 2 * Math.PI * r;
  const part = score === null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  return (
    <span className={`spr-ring is-${tone}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="spr-ring-track" cx={size / 2} cy={size / 2} r={r} />
        {part > 0 && (
          <circle
            className="spr-ring-fill"
            cx={size / 2}
            cy={size / 2}
            r={r}
            strokeDasharray={`${len * part} ${len}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <span className="spr-ring-n">{score === null ? "–" : Math.round(score)}</span>
    </span>
  );
}

/** A requirement in a few words that still say what it is: "NLP experience", "Data science or machine learning". */
function shortReq(text: string): string {
  const t = text.replace(/\s+/g, " ").trim().replace(/^(strong|proven|solid|good|deep|hands-on)\s+/i, "");
  return t.length <= 34 ? t : requirementLabel(t);
}

type ReqState = "met" | "partial" | "not_met" | "unknown";

function ReqChip({ label, state }: { label: string; state: ReqState }) {
  const said = state === "met" ? "Meets" : state === "partial" ? "Partly" : state === "unknown" ? "Can't tell yet" : "Does not meet";
  return (
    <li className={`spr-req is-${state}`} title={`${said}: ${label}`}>
      {state === "met" ? (
        <Check size={11} weight="bold" aria-hidden="true" />
      ) : state === "partial" ? (
        <span className="spr-half" aria-hidden="true" />
      ) : (
        <Minus size={11} weight="bold" aria-hidden="true" />
      )}
      <span className="sr-only">{said}: </span>
      <span className="spr-req-t">{shortReq(label)}</span>
    </li>
  );
}

export function SourcedRow({
  c, verdict, onVerdict, onOpen, reason, criteria, selected = false, fresh = false,
}: {
  c: Candidate;
  verdict?: Verdict | undefined;
  onVerdict: (v: Verdict | null) => void;
  onOpen: () => void;
  reason: string;
  criteria: readonly string[];
  selected?: boolean;
  fresh?: boolean;
}) {
  const name = plainText(c.name);
  const now = c.jobs[0];
  const title = now?.roles[0]?.title ?? c.glance?.jobs[0]?.title ?? "";
  const org = now?.org.name ?? (c.glance?.jobs[0]?.company || c.current.name);
  // Without a job title, the first part of their headline ("ML Engineer at Atlan | NLP, MLOps" -> "ML Engineer at Atlan").
  const head = plainText(c.headline).split(/\s[|•·]\s/)[0]?.trim() ?? "";
  const role = title && org ? `${title} at ${org}` : head || title || org;
  const facts = [role, c.location, c.totalYears > 0 ? `${c.totalYears} ${c.totalYears === 1 ? "yr" : "yrs"}` : ""].filter(Boolean);
  const tone = toneOf(c);
  const word = c.result ? (c.result.display ?? displayFrom(c.result.status, c.result.tier)).label : c.listedAsFound ? "Listed as found" : "Not scored yet";
  const score = c.result && c.result.status === "scored" && c.result.tier ? c.result.score : null;
  const state = (i: number): ReqState => c.checks?.[i] ?? (c.meets[i] ? "met" : "not_met");

  return (
    <article
      className={`spr${selected ? " is-selected" : ""}${verdict ? ` is-${verdict}` : ""}${fresh ? " is-new" : ""}`}
      aria-current={selected ? "true" : undefined}
    >
      <button type="button" className="spr-hit" onClick={onOpen} aria-label={`Open ${name}'s profile`} />
      <span className="spr-face"><Face c={c} size={44} /></span>

      <div className="spr-body">
        <p className="spr-name">
          <span className="spr-name-t">{name}</span>
          {c.linkedinUrl && (
            <a className="spr-link" href={c.linkedinUrl} target="_blank" rel="noreferrer noopener" aria-label={`${name} on LinkedIn`} onClick={(e) => e.stopPropagation()}>
              <LinkedinLogo size={15} weight="fill" aria-hidden="true" />
            </a>
          )}
          {fresh && <span className="spr-new" aria-label="Not opened yet">New</span>}
        </p>
        {facts.length > 0 && <p className="spr-facts">{facts.join(" · ")}</p>}
        {reason && (
          <p className="spr-why">
            <Sparkle size={13} weight="fill" aria-hidden="true" />
            <span>{reason}</span>
          </p>
        )}
        {(criteria.length > 0 || c.foundVia) && (
          <div className="spr-foot">
            {criteria.length > 0 && (
              <ul className="spr-reqs" aria-label="Against the role">
                {criteria.map((label, i) => <ReqChip key={`${label}${i}`} label={label} state={state(i)} />)}
              </ul>
            )}
            {c.foundVia && (
              <span className="spr-via">
                <Robot size={13} aria-hidden="true" />
                Found by automated search
              </span>
            )}
          </div>
        )}
      </div>

      <div className="spr-side">
        <div className="spr-fit">
          <FitRing score={score} tone={tone} />
          <span className={`spr-fit-w is-${tone}`}>{word}</span>
        </div>
        <Verdicts verdict={verdict} onVerdict={onVerdict} name={c.name} />
      </div>
    </article>
  );
}
