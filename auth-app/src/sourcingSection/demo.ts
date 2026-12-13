import type { RequirementResult } from "../api/agent";
import type { CandidateSet } from "../liveCandidate";
import type { MatchResultView } from "../matchResult";
import { CANDIDATES } from "../sourcing";
import type { Candidate } from "../sourcing";
import type { FitTone } from "./model/feed";

/**
 * The Sourcing page without a server (the design harness, a console built without VITE_API_URL): the demo people,
 * found in three batches, and a Search now that brings a few more in one by one, so the page and its arrival animation
 * can be seen and worked on. Never used by a live console.
 */

const TONES: readonly FitTone[] = ["strong", "good", "strong", "partial", "good", "good", "partial", "strong", "good", "partial", "good"];
const LABEL: Record<FitTone, string> = {
  strong: "Strong fit",
  good: "Good fit",
  partial: "Partial fit",
  needs_evidence: "Needs more evidence",
  not_scored: "Not scored yet",
  ruled_out: "Ruled out",
};

function requirementsFor(c: Candidate, tone: FitTone): RequirementResult[] {
  const said = (text: string, verdict: RequirementResult["verdict"]) =>
    ({ id: text, text, importance: "must", weight: 1, verdict, evidence: "", rationale: "", contribution: null }) as RequirementResult;
  const city = c.location.split(",")[0] ?? c.location;
  return [said("PostgreSQL at scale", "met"), said(`Based in ${city}`, "met"), said("Go or Rust", tone === "partial" ? "not_met" : "met")];
}

function asFound(c: Candidate, i: number, found: { at: number; auto: boolean; fresh: boolean; id?: string }): Candidate {
  const tone = TONES[i % TONES.length] ?? "good";
  const tier = tone === "strong" ? "A" : tone === "good" ? "B" : "C";
  const result: MatchResultView = {
    display: { label: LABEL[tone], tone, note: null },
    score: tone === "strong" ? 86 : tone === "good" ? 72 : 55,
    coverage: 90,
    status: "scored",
    fit: tone === "strong" ? 3 : tone === "good" ? 2 : 1,
    toVerify: [],
    requirements: requirementsFor(c, tone),
    strengths: c.highlights.slice(0, 2),
    concerns: [],
    missing: [],
    note: null,
    knockout: null,
    override: null,
    policyVersion: "v2",
    rubricVersion: 1,
    evaluatedAt: null,
    tier,
  };
  return {
    ...c,
    id: found.id ?? c.id,
    foundAt: found.at,
    newToMe: found.fresh,
    result,
    ...(found.auto ? { foundVia: "Found on its own · DB-2" } : {}),
  };
}

const HOUR = 3_600_000;

/** Eleven people in three batches: automated search an hour ago, a search this morning, and yesterday's. */
export function demoSet(campaignId: string, now = Date.now()): CandidateSet {
  const candidates = CANDIDATES.map((c, i) =>
    i < 4
      ? asFound(c, i, { at: now - HOUR - i * 60_000, auto: true, fresh: true })
      : i < 8
        ? asFound(c, i, { at: now - 5 * HOUR - i * 60_000, auto: false, fresh: i < 6 })
        : asFound(c, i, { at: now - 26 * HOUR - i * 60_000, auto: true, fresh: false }),
  );
  return { key: campaignId, campaignId, candidates, criteria: [], reasons: {}, total: candidates.length };
}

/** The people a demo search "finds": copies of the demo people with ids of their own, found now. */
export function demoFinds(round: number, count: number, now = Date.now()): Candidate[] {
  return Array.from({ length: count }, (_, i) => {
    const base = CANDIDATES[(round * count + i) % CANDIDATES.length] as Candidate;
    return asFound(base, i + round, { at: now, auto: false, fresh: true, id: `${base.id}-demo-${round}-${i}` });
  });
}

let rounds = 0;
const pause = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));

/** A demo Search now: up to four people arrive one after another, as a live search's do. */
export async function demoSearch(campaignId: string, want: number, putSet: (set: CandidateSet) => void, getSet: (key: string) => CandidateSet | null): Promise<void> {
  const round = ++rounds;
  await pause(1200);
  for (const person of demoFinds(round, Math.min(want, 4))) {
    const set = getSet(campaignId) ?? demoSet(campaignId);
    putSet({ ...set, candidates: [{ ...person, foundAt: Date.now() }, ...set.candidates], total: set.total + 1 });
    await pause(650);
  }
}

/**
 * Which state the demo page shows, from the address (`#/campaign/sourcing?state=ready`), so every state of the page can
 * be looked at without a server. "people" (the default) is the full list.
 */
export type DemoState = "people" | "loading" | "failed" | "no-jd" | "ready" | "searching" | "searching-more" | "nobody-new" | "all-reviewed";

export function demoState(): DemoState {
  const query = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  return (query.get("state") as DemoState | null) ?? "people";
}

/** The people the demo starts with in a state: none while reading or after a failed read. */
export function demoSetFor(state: DemoState, campaignId: string): CandidateSet | null {
  if (state === "loading" || state === "failed") return null;
  if (state === "no-jd" || state === "ready" || state === "searching" || state === "nobody-new") {
    return { key: campaignId, campaignId, candidates: [], criteria: [], reasons: {}, total: 0 };
  }
  const set = demoSet(campaignId);
  if (state !== "all-reviewed") return set;
  return { ...set, decisions: Object.fromEntries(set.candidates.map((c) => [c.id, "shortlisted" as const])) };
}

/** What the demo says about the campaign around the people: whether it has a job description and whether a search runs. */
export function demoFacts(state: DemoState): { hasJd: boolean; searching: boolean; exhausted: boolean } {
  return { hasJd: state !== "no-jd", searching: state === "searching" || state === "searching-more", exhausted: state === "nobody-new" };
}
