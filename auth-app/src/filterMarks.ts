import type { Values } from "./filters";

/**
 * The words a campaign's filters ask for, found in a person's profile (owner, 17 Dec 2026: "a filter like CFA present in a
 * profile should be properly highlighted"). Pure, so each rule is a line in a test (__tests__/filterMarks.test.ts).
 *
 * Only filters that name something a profile can say, and that tell people apart, are read: titles, skills, words,
 * companies, industries, schools, degrees, fields, certifications, languages of code. Places are not: the search already
 * held everyone to them, so a mark on every card's city says nothing (owner, 17 Dec 2026: "only the relevant parts").
 * Exclusions are never marked (they keep people off the list), and neither are levels, ranges or switches.
 *
 * A term matches as a whole: "CFA" in "CFA Charterholder" but not in "CFAB"; "Spring Boot" only as the two words together.
 * Case is ignored. The longest term wins where two overlap ("Goldman Sachs Asset Management" over "Goldman Sachs").
 */

/** The filters whose values a profile can show, in the order they are read. */
export const MARKED_FILTERS = [
  "titles", "keywords", "must", "nice", "current", "past", "industry", "schools", "degree", "field", "certs", "ghLanguages",
  // The place a filter asks for (owner, 18 Dec 2026: "Mumbai" should be marked too). Marked once a card, on the place.
  "cities", "countries",
] as const;

/** Each filter's values as plain terms, without repeats (case ignored) and without blanks. */
export function filterTermsOf(values: Values | null | undefined): string[] {
  if (!values) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of MARKED_FILTERS) {
    const v = values[id];
    const list = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
    for (const raw of list) {
      if (typeof raw !== "string") continue;
      const term = raw.trim().replace(/\s+/g, " ");
      const key = term.toLowerCase();
      /* One letter marks every "a" and "I" in a profile: a term needs two characters at least. */
      if (term.length < 2 || seen.has(key)) continue;
      seen.add(key);
      out.push(term);
    }
  }
  return out;
}

/** A piece of a line: `term` is the filter value it matched, on matched pieces only. */
export type FilterPiece = { text: string; term?: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/* Letters and digits on either side mean the term is inside a longer word: "CA" is not marked in "CAD" or "Kafka". */
const EDGE_BEFORE = "(?<![\\p{L}\\p{N}])";
const EDGE_AFTER = "(?![\\p{L}\\p{N}])";

const compiled = new Map<string, { re: RegExp; byKey: Map<string, string> } | null>();

function matcherOf(terms: readonly string[]): { re: RegExp; byKey: Map<string, string> } | null {
  const key = terms.join("\u0000");
  if (compiled.has(key)) return compiled.get(key) ?? null;
  const usable = terms.filter((t) => t.trim().length >= 2);
  let made: { re: RegExp; byKey: Map<string, string> } | null = null;
  if (usable.length) {
    /* Longest first, so a regex alternation tries "Goldman Sachs Asset Management" before "Goldman Sachs". Spaces in a term
       match any run of spaces in the profile. */
    const sorted = [...usable].sort((a, b) => b.length - a.length);
    const body = sorted.map((t) => escape(t).replace(/\s+/g, "\\s+")).join("|");
    made = { re: new RegExp(`${EDGE_BEFORE}(?:${body})${EDGE_AFTER}`, "giu"), byKey: new Map(sorted.map((t) => [t.toLowerCase().replace(/\s+/g, " "), t])) };
  }
  /* The few term lists a page uses are kept; a long session with many campaigns starts over rather than growing. */
  if (compiled.size > 50) compiled.clear();
  compiled.set(key, made);
  return made;
}

/** Splits `text` into pieces, each matched piece carrying the filter value it matched. Keeps every character. */
export function splitByTerms(text: string, terms: readonly string[]): FilterPiece[] {
  const m = text ? matcherOf(terms) : null;
  if (!m) return text ? [{ text }] : [];
  const out: FilterPiece[] = [];
  let last = 0;
  m.re.lastIndex = 0;
  for (const hit of text.matchAll(m.re)) {
    const at = hit.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ text: hit[0], term: m.byKey.get(hit[0].toLowerCase().replace(/\s+/g, " ")) ?? hit[0] });
    last = at + hit[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Whether `text` holds any of the terms. */
export const hasTerm = (text: string, terms: readonly string[]): boolean => splitByTerms(text, terms).some((p) => p.term);

/** The terms found anywhere in `texts`, in the filters' order: "Matches your filters: CFA, Valuation". */
export function termsFoundIn(texts: readonly string[], terms: readonly string[]): string[] {
  const found = new Set<string>();
  for (const text of texts) for (const p of splitByTerms(text, terms)) if (p.term) found.add(p.term);
  return terms.filter((t) => found.has(t));
}
