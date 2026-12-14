import type { Icon } from "@phosphor-icons/react";
import { Briefcase, Buildings, DotsThree, EnvelopeSimple, Factory, GraduationCap, Hourglass, Lightning, ListChecks, MagnifyingGlass, MapPin, Prohibit, Stairs, Timer, Wallet } from "@phosphor-icons/react";
import type { Control, FilterDef, Value, Values } from "./filters";
import { ALL_FILTERS, CATEGORIES, isActive } from "./filters";
import type { SourceMode } from "./sources";

/**
 * The filter panel beside a campaign's chat: Weekday's groups, limited to what our searches read.
 *
 * Each group is a box with a header (icon, label, what is set, open/close) and the controls under it. The order follows a recruiter's
 * narrowing: which job, how many years, where, which skills, from which companies, industry, colleges, words on the profile, then the
 * rest of the catalogue under "More filters". Salary and notice period exist only in our own database, so the groups show only when the
 * campaign searches it alone; elsewhere they would be set and silently ignored.
 */

export type PanelGroup = {
  id: string;
  label: string;
  Icon: Icon;
  filters: readonly string[];
  /** The source's own options for a filter, where they differ from the catalogue's (DB-2's seniority levels). */
  controls?: Readonly<Record<string, Control>>;
};

/**
 * What each source can be asked (docs/plans/source-filters.md, from both providers' API references, 6 Dec 2026). A filter shows only
 * where it does something: it narrows the search, or it is checked when each profile is read. No explanatory lines (owner, 6 Dec):
 * labels and controls only.
 *
 *   DB-1   titles (now or before), seniority, function, years and years at the company, cities and countries, companies now and
 *          before, headcount, industry, company type, schools, degree, field of study, headline words, open to work, recent moves.
 *          Skills rank: profiles often leave them out, so a skill filter would drop good people.
 *   DB-2   titles (similar titles on unless asked to be exact), titles to leave out, its eleven levels, places and places to leave out,
 *          the employer's industry (its own list) and headcount, verified email. No years, skills, schools or past employers: those
 *          are read from each profile.
 */

/**
 * Everyone to keep off the list, in one place (owner, 11 Dec 2026, as Naukri has it): titles, companies now or ever, industries,
 * places, skills and words. Every source honours each one: the server leaves out anyone a found profile shows them on, whatever the
 * source could be asked (sourcing/exclusions.ts).
 */
const EXCLUDE_GROUP: PanelGroup = {
  id: "exclude", label: "Exclude", Icon: Prohibit,
  filters: ["excludeTitles", "excludeCo", "excludePastCo", "excludeIndustry", "excludePlaces", "exclude", "excludeKeywords"],
  controls: { excludeIndustry: { kind: "tags", suggestions: [], placeholder: "Add an industry" } },
};
const DB1_GROUPS: readonly PanelGroup[] = [
  { id: "titles", label: "Job titles", Icon: Briefcase, filters: ["titles", "pastTitles"] },
  { id: "level", label: "Seniority and function", Icon: Stairs, filters: ["seniority", "function"] },
  { id: "years", label: "Experience", Icon: Timer, filters: ["years", "currentRole"] },
  { id: "location", label: "Location", Icon: MapPin, filters: ["cities", "countries", "workMode"] },
  { id: "skills", label: "Skills", Icon: Lightning, filters: ["must", "nice"] },
  {
    id: "companies", label: "Companies", Icon: Buildings, filters: ["current", "past", "size", "type"],
  },
  {
    id: "industry", label: "Industry", Icon: Factory, filters: ["industry"],
  },
  { id: "colleges", label: "Education", Icon: GraduationCap, filters: ["schools", "tier", "degree", "field"] },
  { id: "keywords", label: "Keywords", Icon: MagnifyingGlass, filters: ["keywords"] },
  EXCLUDE_GROUP,
];

const DB2_LEVELS: Control = {
  kind: "chips",
  options: ["Intern", "Entry level", "Senior", "Manager", "Head", "Director", "VP", "C-level", "Partner", "Founder", "Owner"],
};
const DB2_GROUPS: readonly PanelGroup[] = [
  { id: "titles", label: "Job titles", Icon: Briefcase, filters: ["titles", "exactTitles"] },
  { id: "level", label: "Seniority", Icon: Stairs, filters: ["seniority"], controls: { seniority: DB2_LEVELS } },
  { id: "years", label: "Experience", Icon: Timer, filters: ["years"] },
  { id: "location", label: "Location", Icon: MapPin, filters: ["cities", "countries"] },
  {
    id: "companies", label: "Company", Icon: Buildings, filters: ["industry", "size"],
    controls: {
      industry: { kind: "tags", suggestions: ["Computer Software", "Internet", "Financial Services", "Information Technology & Services"], placeholder: "Add an industry" },
    },
  },
  { id: "contact", label: "Contact", Icon: EnvelopeSimple, filters: ["verifiedEmail"] },
  { id: "skills", label: "Skills", Icon: Lightning, filters: ["must", "nice"] },
  { id: "read", label: "Background", Icon: ListChecks, filters: ["current", "past", "schools", "keywords"] },
  EXCLUDE_GROUP,
];

const DB_GROUPS: readonly PanelGroup[] = [
  { id: "titles", label: "Job titles", Icon: Briefcase, filters: ["titles", "pastTitles"] },
  { id: "years", label: "Total experience", Icon: Timer, filters: ["years"] },
  { id: "location", label: "Location", Icon: MapPin, filters: ["cities", "countries", "workMode"] },
  { id: "skills", label: "Skills", Icon: Lightning, filters: ["must", "nice"] },
  { id: "companies", label: "Companies", Icon: Buildings, filters: ["current", "past", "model"] },
  { id: "industry", label: "Industry", Icon: Factory, filters: ["industry"] },
  { id: "colleges", label: "Colleges", Icon: GraduationCap, filters: ["tier", "schools"] },
  { id: "keywords", label: "Keywords", Icon: MagnifyingGlass, filters: ["keywords"] },
  { id: "salary", label: "Salary", Icon: Wallet, filters: ["ctc", "expected"] },
  { id: "notice", label: "Notice period", Icon: Hourglass, filters: ["notice"] },
  EXCLUDE_GROUP,
];

/** Filters only one source understands, kept out of the others' "More filters". */
const DB2_ONLY = new Set(["exactTitles", "verifiedEmail"]);
const OWN_DB_ONLY = new Set(["ctc", "expected", "notice"]);
/** What DB-1's "More filters" holds: what its search reads beyond the main groups. */
const DB1_MORE = ["openToWork", "recentMove", "active", "radius", "certs", "spoken", "tenure", "model", "inRole", "skillMatch", "gradYear", "timezones"];

/** The groups for a campaign that searches `mode`, "More filters" last where the source reads more than the main groups. */
export function panelGroups(mode: SourceMode): PanelGroup[] {
  if (mode === "apollo") return [...DB2_GROUPS];
  if (mode === "database") {
    const inMain = new Set(DB_GROUPS.flatMap((g) => g.filters));
    const rest = CATEGORIES.flatMap((c) => c.filters.map((f) => f.id)).filter((id) => !inMain.has(id) && !DB2_ONLY.has(id));
    return [...DB_GROUPS, { id: "more", label: "More filters", Icon: DotsThree, filters: rest }];
  }
  const inMain = new Set(DB1_GROUPS.flatMap((g) => g.filters));
  const more = DB1_MORE.filter((id) => !inMain.has(id) && !OWN_DB_ONLY.has(id) && ALL_FILTERS.has(id));
  return [...DB1_GROUPS, { id: "more", label: "More filters", Icon: DotsThree, filters: more }];
}

/** The filters whose typed words are completed from the source's own values (the server's `DB1_LOOKUP` and DB-2's lists). */
const LOOKUP_DB1 = new Set(["titles", "excludeTitles", "cities", "countries", "current", "excludeCo", "past", "industry", "excludeIndustry", "schools", "must", "nice", "exclude"]);
const LOOKUP_DB2 = new Set(["titles", "excludeTitles", "cities", "countries", "excludePlaces", "industry"]);
export const looksUp = (mode: SourceMode, id: string): boolean =>
  mode === "apollo" ? LOOKUP_DB2.has(id) : mode === "database" ? false : LOOKUP_DB1.has(id);

/** A filter as a group shows it: the catalogue's, with the source's own options where the group gives them. */
export function defIn(g: PanelGroup, id: string): FilterDef | undefined {
  const def = ALL_FILTERS.get(id);
  const control = g.controls?.[id];
  return def && control ? { ...def, control } : def;
}

export const defOf = (id: string): FilterDef | undefined => ALL_FILTERS.get(id);

const isEmpty = (v: unknown): boolean =>
  v === undefined || v === null || v === false || v === "" || (Array.isArray(v) && v.length === 0);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const activeIn = (id: string, values: Values): boolean => {
  const def = defOf(id);
  return def ? isActive(def, values[id]) : !isEmpty(values[id]);
};

/** One filter's value in a few words: "4–10 yrs", "Bengaluru +1", "Product". Null when it narrows nothing. */
export function valueWords(id: string, v: Value | undefined): string | null {
  const def = defOf(id);
  if (!def || v === undefined || !isActive(def, v)) return null;
  const c = def.control;
  if (c.kind === "range" && Array.isArray(v) && v.length === 2) {
    const [a, b] = v as unknown as readonly [number, number];
    const unit = c.unit ? ` ${c.unit}` : "";
    if (a > c.min && b < c.max) return `${a}–${b}${unit}`;
    if (a > c.min) return `${a}+${unit}`;
    return `up to ${b}${unit}`;
  }
  if (c.kind === "toggle") return def.label;
  if (Array.isArray(v)) {
    const list = v as readonly string[];
    return list.length > 2 ? `${list.slice(0, 2).join(", ")} +${list.length - 2}` : list.join(", ");
  }
  return String(v);
}

/** What a closed group shows on its right: its first values, cut short by the header. */
export function groupSummary(g: PanelGroup, values: Values): string | null {
  const parts = g.filters.flatMap((id) => {
    const w = valueWords(id, values[id]);
    return w ? [w] : [];
  });
  if (!parts.length) return null;
  return g.id === "more" ? `${parts.length} set` : parts.join(" · ");
}

export const groupIsSet = (g: PanelGroup, values: Values): boolean => g.filters.some((id) => activeIn(id, values));

/** How many values narrow the search: each title, city and skill counts, and each range or choice counts once. */
export function valueCount(values: Values): number {
  let n = 0;
  for (const [id, v] of Object.entries(values)) {
    if (!activeIn(id, values)) continue;
    n += Array.isArray(v) && (v.length === 0 || typeof v[0] === "string") ? v.length : 1;
  }
  return n;
}

/** Whether a filter holds what the job description or brief put there: set, and the same as the base the requirements give. */
export function fromJd(id: string, base: Values, values: Values): boolean {
  return activeIn(id, values) && same(base[id], values[id]);
}

export type Changes = { added: string[]; removed: string[]; n: number };

/**
 * What the draft changes from what the last search used, value by value: "+ Fintech", "− Kubernetes". A range or a single choice
 * that moved is one change, said as its new value ("Total experience 4–10 yrs"), or as taken off.
 */
export function changesOf(applied: Values, draft: Values): Changes {
  const added: string[] = [];
  const removed: string[] = [];
  for (const id of new Set([...Object.keys(applied), ...Object.keys(draft)])) {
    const was = activeIn(id, applied) ? applied[id] : undefined;
    const now = activeIn(id, draft) ? draft[id] : undefined;
    if (same(was, now)) continue;
    const listOf = (v: Value | undefined): readonly string[] | null =>
      Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as readonly string[]) : null;
    const a = listOf(was) ?? (was === undefined ? [] : null);
    const b = listOf(now) ?? (now === undefined ? [] : null);
    if (a && b && (listOf(was) || listOf(now))) {
      for (const x of b) if (!a.includes(x)) added.push(x);
      for (const x of a) if (!b.includes(x)) removed.push(x);
      continue;
    }
    const label = defOf(id)?.label ?? id;
    const words = valueWords(id, now);
    if (words) added.push(defOf(id)?.control.kind === "toggle" ? label : `${label} ${words}`);
    else removed.push(label);
  }
  return { added, removed, n: added.length + removed.length };
}

/** "+ Fintech, − Kubernetes": the line the chat shows for a search with changed filters. Four at most, then how many more. */
export function changeLine(c: Changes): string {
  const all = [...c.added.map((x) => `+ ${x}`), ...c.removed.map((x) => `− ${x}`)];
  const shown = all.slice(0, 4).join(", ");
  return all.length > 4 ? `${shown} and ${all.length - 4} more` : shown;
}

/** The keys whose value differs between two sets of filters: what the agent changed while a draft was open. */
export function changedKeys(before: Values, after: Values): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
    (id) => !same(activeIn(id, before) ? before[id] : undefined, activeIn(id, after) ? after[id] : undefined),
  );
}

/** The draft with the agent's changes put in: what the agent set wins for those keys, the person's own edits stay for the rest. */
export function mergeAgent(draft: Values, after: Values, keys: readonly string[]): Values {
  const out: Record<string, Value> = { ...draft };
  for (const k of keys) {
    const v = after[k];
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  return out;
}

/** The group a filter sits in, for "Searched for" and the agent's flash. */
export function groupOfFilter(groups: readonly PanelGroup[], id: string): string | null {
  return groups.find((g) => g.filters.includes(id))?.id ?? null;
}

/**
 * A search the filter panel started is a quiet turn (no message of the person's), but what changed is worth a line where the
 * person's message would be: "Filters changed: + iOS Developer, − Kotlin". Other quiet turns (a button, an answered card) stay silent.
 */
export function filterNoteOf(label: string | undefined): string | null {
  const l = label?.trim() ?? "";
  return l.startsWith("Filters changed:") || l === "Search again with the filters" ? l : null;
}

