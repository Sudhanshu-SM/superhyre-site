import { splitByTerms } from "../../filterMarks";
import type { Candidate } from "../../sourcing";

/**
 * What a person's card says, worked out once from the candidate (pure; __tests__/sourcingFeed.test.ts). It is built for
 * the five-second call a recruiter makes on a list: where they are now and at what level, how many years, where, the
 * last company and how long people stay, the school, the skills the role asks for, and how many of the must-haves they
 * meet with the main gap named.
 *
 * Only the role's own words are marked (in the job lines and the skills), so the marks mean something. A card never
 * says "not listed": a row with nothing is left out. When the source gave no work history, the current role and the
 * skills come from the person's headline ("Platform Engineer at CRED | Terraform, Docker, Linux").
 */

/**
 * A piece of a line; `hit` pieces are words the role asks for, `org` is the company in a job line, and `filter` names the
 * campaign filter value the piece matched exactly (filterMarks.ts): the strongest mark, over the other two.
 */
export type Mark = { text: string; hit: boolean; org?: true; filter?: string; point?: true };

export type CardRow = {
  label: "Current" | "Previous" | "Education" | "Skills";
  /** The row's items (several skills, or one job), shown with a divider between them. */
  items: Mark[][];
  /** How many more there are than shown ("+2 more" jobs, "+9" skills). */
  more: number;
};

/** The must-haves (knockouts and musts) and how many are met; a partial counts as not met yet. */
export type MustHaves = {
  met: number;
  total: number;
  /** The first must-have not met, in a few words, and whether it is missing or just not shown yet. */
  gap: { text: string; kind: "missing" | "to check" } | null;
  /** Every must-have in a few words, met first, then missing, then still to check: the card's check line. */
  items: { text: string; state: MustState }[];
};

export type MustState = "met" | "missing" | "to check";

export type CardFacts = {
  /** The model's read, with filter values marked. */
  read: Mark[];
  /** The place, with a filter's city or country marked. */
  place: Mark[];
  /** "4 yrs"; null when the source gave no dates. */
  years: string | null;
  /** "2 yrs a job" on average; null with one job or no dates. */
  tenure: string | null;
  location: string;
  /** Signals worth a glance: "Open to work", "Changed job recently". */
  flags: string[];
  /** Current, Previous, Education, Skills: those that have something. */
  rows: CardRow[];
  /** Null before they are scored, or when the role has no must-haves. */
  must: MustHaves | null;
};

const MAX_SKILLS = 16;
const MUST_ORDER: readonly MustState[] = ["met", "missing", "to check"];

/* Words that say nothing about this role on their own: never marked. */
const PLAIN = new Set(
  ("a an and or the of in on at to for with by from as is are be into via per not no any all its it this that "
    + "experience experienced years year yrs hands strong good solid proven deep working work knowledge familiarity understanding "
    + "ability skills skill using use used equivalent including such similar etc must have nice plus least more than "
    + "production running scale large high level senior junior lead principal staff engineer engineering engineers developer "
    + "manager role team teams company companies based remote india one two three four five six seven eight nine ten")
    .split(" "),
);

/* A word as people write it in a profile: letters and digits, with the joins skills use (C++, CI/CD, Node.js, C#). */
const WORD = /[A-Za-z0-9][A-Za-z0-9+#./-]*[A-Za-z0-9+#]|[A-Za-z0-9]/g;

const norm = (w: string) => w.toLowerCase().replace(/[.]+$/, "");

/** The words worth marking, from what the role asks for (requirements, the campaign's title). */
export function keywordsOf(texts: readonly string[]): ReadonlySet<string> {
  const out = new Set<string>();
  for (const text of texts) {
    for (const raw of text.match(WORD) ?? []) {
      const w = norm(raw);
      if (PLAIN.has(w) || /^\d+\+?$/.test(w)) continue;
      if (w.length < 3 && !/[+#/]/.test(w)) continue;
      out.add(w);
      /* "CI/CD" is also written "CI" and "CD"; "Node.js" as "Node". */
      for (const part of w.split(/[/.]/)) if (part.length >= 3 && !PLAIN.has(part)) out.add(part);
    }
  }
  return out;
}

/**
 * Splits a line into marked and plain pieces, keeping every character. A filter value found whole (`terms`) is marked as
 * such first; the role's words are looked for in the rest.
 */
export function markText(text: string, keywords: ReadonlySet<string>, terms: readonly string[] = []): Mark[] {
  if (terms.length) {
    return splitByTerms(text, terms).flatMap((p): Mark[] => (p.term ? [{ text: p.text, hit: true, filter: p.term }] : markWords(p.text, keywords)));
  }
  return markWords(text, keywords);
}

function markWords(text: string, keywords: ReadonlySet<string>): Mark[] {
  const out: Mark[] = [];
  let last = 0;
  const push = (piece: string, hit: boolean) => {
    if (!piece) return;
    const prev = out[out.length - 1];
    if (prev && prev.hit === hit) prev.text += piece;
    else out.push({ text: piece, hit });
  };
  for (const m of text.matchAll(WORD)) {
    const at = m.index ?? 0;
    push(text.slice(last, at), false);
    push(m[0], keywords.has(norm(m[0])));
    last = at + m[0].length;
  }
  push(text.slice(last), false);
  /* Marked words with only a space between them read as one mark ("Product Analyst", not "Product" and "Analyst"). */
  for (let i = out.length - 2; i > 0; i--) {
    const [before, gap, after] = [out[i - 1], out[i], out[i + 1]];
    if (before?.hit && after?.hit && gap && !gap.hit && /^\s+$/.test(gap.text)) {
      before.text += gap.text + after.text;
      out.splice(i, 2);
    }
  }
  return out;
}

const hits = (marks: readonly Mark[]) => marks.some((m) => m.hit);
const filterHits = (marks: readonly Mark[]) => marks.some((m) => m.filter);

/** "Platform Engineer at CRED | Terraform, Docker, Linux" → the role, and the skills after the bar. */
export function headlineParts(headline: string): { role: string; skills: string[] } {
  const [role = "", ...rest] = headline.split("|").map((s) => s.trim());
  const skills = rest.join(",").split(/[,·•]/).map((s) => s.trim()).filter(Boolean);
  return { role, skills };
}

type Job = { title: string; company: string };

function jobsOf(c: Candidate): Job[] {
  if (c.glance?.jobs.length) return c.glance.jobs.map((j) => ({ title: j.title, company: j.company }));
  return c.jobs.map((j) => ({ title: j.roles[0]?.title ?? "", company: j.org.name }));
}

function schoolOf(c: Candidate): { school: string; degree: string } | null {
  const s = c.glance?.schools[0] ?? (c.schools[0] ? { school: c.schools[0].org.name, degree: c.schools[0].degree } : null);
  /* A school the source sent as blank or spaces is no school: no empty Education line on the card. */
  const school = s?.school?.trim();
  return school ? { school, degree: (s?.degree ?? "").trim() } : null;
}

function skillsOf(c: Candidate, fromHeadline: readonly string[]): string[] {
  const listed = c.glance?.skills.length ? [...c.glance.skills] : Object.values(c.skills).flat();
  return (listed.length ? listed : [...fromHeadline]).filter(isSkill);
}

/**
 * A skill as a person lists one, not a phrase from their headline: a few words, no years ("5+ Years of Experience"), no
 * handle ("@building Strike"), no slogan ("Driving Engagement and Growth").
 */
export function isSkill(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 40 || t.startsWith("@")) return false;
  if (/\b\d+\s*\+?\s*(?:years?|yrs?)\b/i.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length > 4) return false;
  return !/^(?:driving|crafting|passionate|building|helping|creating|delivering|turning|making|aspiring|seeking|dedicated)\b/i.test(t);
}

const yearsWords = (n: number) => (n >= 1 ? `${Math.round(n)} ${Math.round(n) === 1 ? "yr" : "yrs"}` : null);

/**
 * `short`: a requirement in a few words (Sourcing.tsx's requirementLabel), passed in so this stays free of the UI.
 * `keywords`: from keywordsOf; the words marked on the card.
 */
/** "individual contributor" → "Individual contributor"; "iOS" and "GA4" stay as written. */
const capitalised = (text: string): string => (/^[a-z](?![A-Z])/.test(text) ? text[0]!.toUpperCase() + text.slice(1) : text);

export function cardFactsOf(
  c: Candidate,
  short: (text: string) => string,
  keywords: ReadonlySet<string> = new Set(),
  /** The campaign's filter values (filterMarks.ts filterTermsOf), marked where the card shows them whole. */
  terms: readonly string[] = [],
  /** The line under the name (the model's read, or the headline). */
  readText = "",
): CardFacts {
  const head = headlineParts(c.headline);
  const jobs = jobsOf(c).filter((j) => j.title || j.company);
  const school = schoolOf(c);
  /* Only what the filters ask for is marked (owner, 17 Dec 2026: "only the relevant parts", one orange pen): not every
     company, not each word of the role. The role's words still order the skills. */
  /* Two marks, two shades of the same orange: a filter's value (deeper), and an essential point the judge named about this
     person (lighter). A filter's value wins where both cover the same words. */
  const points = c.keyPoints ?? [];
  const onlyFilters = (text: string): Mark[] =>
    splitByTerms(text, terms).flatMap((p): Mark[] =>
      p.term
        ? [{ text: p.text, hit: true, filter: p.term }]
        : splitByTerms(p.text, points).map((q) => (q.term ? { text: q.text, hit: true, point: true as const } : { text: q.text, hit: false })),
    );

  const rows: CardRow[] = [];
  const job = (title: string, company: string): Mark[] =>
    company ? [...(title ? [...onlyFilters(title), { text: " at ", hit: false }] : []), ...onlyFilters(company)] : onlyFilters(title);
  const headRole = (role: string): Mark[] => {
    const at = role.toLowerCase().lastIndexOf(" at ");
    return at > 0 ? job(role.slice(0, at), role.slice(at + 4).trim()) : onlyFilters(role);
  };
  const current = jobs[0] ? job(jobs[0].title, jobs[0].company) : head.role ? headRole(head.role) : null;
  const previous = jobs[1] ? job(jobs[1].title, jobs[1].company) : null;
  /* Skills a filter names first, then the role's, then the rest in the order the profile lists them. */
  const all = skillsOf(c, head.skills);
  const roleWord = (text: string) => hits(markText(text, keywords));
  const skills = all
    .map((text) => ({ marks: onlyFilters(text), role: roleWord(text) }))
    .sort((a, b) => Number(filterHits(b.marks)) - Number(filterHits(a.marks)) || Number(hits(b.marks)) - Number(hits(a.marks)) || Number(b.role) - Number(a.role))
    .map((x) => x.marks);
  const shownSkills = skills.slice(0, MAX_SKILLS);
  const education = school ? onlyFilters([school.degree, school.school].filter(Boolean).join(", ")) : null;
  const read = onlyFilters(readText);

  /* Each filter value is marked once on a card, where it tells most: the current job, the one before, the skills, the
     school, then the line under the name. "CFA" in the skills is not marked again in the read. */
  const seen = new Set<string>();
  const once = (marks: Mark[]): Mark[] =>
    marks.map((m) => {
      if (!m.filter && !m.point) return m;
      const key = (m.filter ?? `point:${m.text}`).toLowerCase();
      if (seen.has(key)) return { text: m.text, hit: false };
      seen.add(key);
      return m;
    });
  const placeOnce = once(onlyFilters(c.location));
  if (current) rows.push({ label: "Current", items: [once(current)], more: 0 });
  if (previous) rows.push({ label: "Previous", items: [once(previous)], more: Math.max(0, jobs.length - 2) });
  const skillRow = shownSkills.map(once);
  if (education) rows.push({ label: "Education", items: [once(education)], more: 0 });
  if (skills.length) {
    const total = Math.max(all.length, c.glance?.skillCount ?? 0);
    rows.push({ label: "Skills", items: skillRow, more: Math.max(0, total - shownSkills.length) });
  }
  const readOnce = once(read);

  const musts = (c.result?.requirements ?? []).filter((r) => r.importance === "knockout" || r.importance === "must");
  const missing = musts.find((r) => r.verdict === "not_met");
  const open = musts.find((r) => r.verdict !== "met" && r.verdict !== "not_met");
  const gapOf = missing ?? open;
  const must: MustHaves | null = musts.length
    ? {
        met: musts.filter((r) => r.verdict === "met").length,
        total: musts.length,
        gap: gapOf ? { text: short(gapOf.text), kind: missing ? "missing" : "to check" } : null,
        items: musts
          .map((r) => ({ text: capitalised(short(r.text)), state: (r.verdict === "met" ? "met" : r.verdict === "not_met" ? "missing" : "to check") as MustState }))
          .sort((a, b) => MUST_ORDER.indexOf(a.state) - MUST_ORDER.indexOf(b.state)),
      }
    : null;

  const flags = [c.openToWork ? "Open to work" : "", c.recentlyChangedJob ? "Changed job recently" : ""].filter(Boolean);
  return {
    read: readOnce,
    place: placeOnce,
    years: yearsWords(c.totalYears),
    tenure: jobs.length > 1 && c.avgTenure >= 1 ? `${Math.round(c.avgTenure)} ${Math.round(c.avgTenure) === 1 ? "yr" : "yrs"} a job` : null,
    location: c.location,
    flags,
    rows,
    must,
  };
}
