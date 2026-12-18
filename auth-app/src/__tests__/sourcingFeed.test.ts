import { describe, expect, it } from "vitest";
import type { MatchResultView } from "../matchResult";
import type { Candidate } from "../sourcing";
import { cardFactsOf, headlineParts, keywordsOf, markText, type CardRow } from "../sourcingSection/model/card";
import { emptyKindOf, type EmptyInput } from "../sourcingSection/model/emptyState";
import { DEFAULT_SHOW, fitToneOf, groupPeople, narrowPeople, newCount, nextNewId, sortPeople, whenFound } from "../sourcingSection/model/feed";
import { costWords, foundLine } from "../sourcingSection/model/words";

const NOW = new Date(2026, 11, 9, 15, 30);
const at = (h: number, m: number, dayOffset = 0) => new Date(2026, 11, 9 + dayOffset, h, m).getTime();

type Tone = "strong" | "good" | "partial" | "not_scored";

function person(id: string, over: Partial<Candidate> & { tone?: Tone } = {}): Candidate {
  const { tone, ...rest } = over;
  return {
    id,
    name: `Person ${id}`,
    headline: `Analyst ${id}`,
    location: "Bengaluru",
    totalYears: 4,
    jobs: [],
    schools: [],
    skills: {},
    current: { name: "Swiggy" },
    ...(tone ? { result: { display: { label: tone, tone, note: null }, requirements: [] } as unknown as MatchResultView } : {}),
    ...rest,
  } as unknown as Candidate;
}

describe("what Show lets through", () => {
  const people = [
    person("a", { tone: "strong", newToMe: true }),
    person("b", { tone: "good" }),
    person("c", { tone: "partial", newToMe: true, name: "Ananya Rao" }),
  ];

  it("leaves out people already decided", () => {
    expect(narrowPeople(people, { a: "shortlisted" }, new Set(), DEFAULT_SHOW).map((c) => c.id)).toEqual(["b", "c"]);
  });
  it("narrows by fit", () => {
    expect(narrowPeople(people, {}, new Set(), { ...DEFAULT_SHOW, fit: "good" }).map((c) => c.id)).toEqual(["b"]);
  });
  it("shows only people new to this member, counting what they opened on this visit", () => {
    const show = { ...DEFAULT_SHOW, newOnly: true };
    expect(narrowPeople(people, {}, new Set(), show).map((c) => c.id)).toEqual(["a", "c"]);
    expect(narrowPeople(people, {}, new Set(["a"]), show).map((c) => c.id)).toEqual(["c"]);
    expect(newCount(people, new Set(["c"]))).toBe(1);
  });
  it("finds by name or company, ignoring case", () => {
    expect(narrowPeople(people, {}, new Set(), { ...DEFAULT_SHOW, query: "ananya" }).map((c) => c.id)).toEqual(["c"]);
    expect(narrowPeople(people, {}, new Set(), { ...DEFAULT_SHOW, query: "SWIGGY" })).toHaveLength(3);
  });
});

describe("fit", () => {
  it("is what the server says, and 'not scored' (never a miss) before anyone read them", () => {
    expect(fitToneOf(person("a", { tone: "strong" }))).toBe("strong");
    expect(fitToneOf(person("b", { scored: false }))).toBe("not_scored");
  });
});

describe("order and groups", () => {
  const people = [
    person("old-good", { tone: "good", foundAt: at(9, 0) }),
    person("new-partial", { tone: "partial", foundAt: at(15, 25), foundVia: "Found on its own · DB-2" }),
    person("new-strong", { tone: "strong", foundAt: at(15, 22), foundVia: "Found on its own · DB-2", totalYears: 9 }),
    person("old-strong", { tone: "strong", foundAt: at(9, 5) }),
  ];

  it("sorts best fit first, newest within a fit", () => {
    expect(sortPeople(people, "fit").map((c) => c.id)).toEqual(["new-strong", "old-strong", "old-good", "new-partial"]);
  });
  it("puts people found together in one batch, newest batch first, best fit first inside it", () => {
    const groups = groupPeople(people, "newest", NOW);
    expect(groups.map((g) => g.people.map((c) => c.id))).toEqual([["new-strong", "new-partial"], ["old-strong", "old-good"]]);
    expect(groups.map((g) => g.title)).toEqual(["Just now · 2 from automated search", "Today 09:05 · 2 found"]);
  });
  it("keeps a batch's key while a search adds people to it, so the group is not rebuilt", () => {
    const before = groupPeople(people, "newest", NOW)[0]?.key;
    const joined = [...people, person("newer", { tone: "good", foundAt: at(15, 27), foundVia: "Found on its own · DB-2" })];
    const after = groupPeople(joined, "newest", NOW)[0];
    expect(after?.people).toHaveLength(3);
    expect(after?.key).toBe(before);
  });
  it("groups by fit level when sorted by fit, and not at all by years", () => {
    expect(groupPeople(people, "fit", NOW).map((g) => g.title)).toEqual(["Strong fit · 2", "Good fit · 1", "Partial fit · 1"]);
    const byYears = groupPeople(people, "years", NOW);
    expect(byYears).toHaveLength(1);
    expect(byYears[0]?.people[0]?.id).toBe("new-strong");
  });
  it("says when in plain words", () => {
    expect(whenFound(at(15, 25), NOW)).toBe("Just now");
    expect(whenFound(at(13, 2), NOW)).toBe("Today 13:02");
    expect(whenFound(at(15, 27, -1), NOW)).toBe("Yesterday 15:27");
    expect(whenFound(at(15, 27, -2), NOW)).toBe("7 Dec 15:27");
  });
});

describe("the empty state", () => {
  const base: EmptyInput = { failed: false, found: 0, waiting: 0, shown: 0, hasJd: true, searching: false, exhausted: false };
  it("asks for the job description first, then is ready to search", () => {
    expect(emptyKindOf({ ...base, hasJd: false })).toBe("no-jd");
    expect(emptyKindOf(base)).toBe("ready");
  });
  it("says a search is running, or that nobody new matches, or that the read failed", () => {
    expect(emptyKindOf({ ...base, searching: true })).toBe("searching");
    expect(emptyKindOf({ ...base, exhausted: true })).toBe("nobody-new");
    expect(emptyKindOf({ ...base, failed: true })).toBe("failed");
  });
  it("celebrates everyone reviewed, and tells apart a list Show has hidden", () => {
    expect(emptyKindOf({ ...base, found: 12 })).toBe("all-reviewed");
    expect(emptyKindOf({ ...base, found: 12, waiting: 4 })).toBe("hidden-by-show");
    expect(emptyKindOf({ ...base, found: 12, waiting: 4, shown: 4 })).toBeNull();
  });
});

describe("a person's card", () => {
  const text = (row: CardRow | undefined) => row?.items.map((item) => item.map((m) => m.text).join("")) ?? [];
  const marked = (row: CardRow | undefined) => row?.items.flatMap((item) => item.filter((m) => m.hit).map((m) => m.text)) ?? [];

  it("gives the five-second read: where now, before, school, the role's skills first, must-haves met with the gap", () => {
    const c = person("a", {
      totalYears: 5,
      avgTenure: 2,
      openToWork: true,
      glance: {
        jobs: [
          { title: "Product Analyst", company: "Swiggy", current: true },
          { title: "Data Analyst", company: "Zomato", current: false },
          { title: "Intern", company: "Flipkart", current: false },
        ],
        schools: [{ school: "IIT Kharagpur", degree: "B.Tech" }],
        skills: ["Python", "Tableau", "SQL", "A/B testing"],
        skillCount: 14,
      },
      result: {
        display: { label: "Strong fit", tone: "strong", note: null },
        requirements: [
          { text: "SQL", verdict: "met", importance: "must" },
          { text: "A/B testing", verdict: "met", importance: "knockout" },
          { text: "Fintech", verdict: "unknown", importance: "must" },
          { text: "Python", verdict: "not_met", importance: "must" },
          { text: "Tableau", verdict: "not_met", importance: "nice" },
        ],
      } as unknown as MatchResultView,
    });
    const facts = cardFactsOf(c, (t) => t, keywordsOf(["Advanced SQL and A/B testing", "Product Analyst"]), ["Product Analyst", "SQL"]);
    expect(facts).toMatchObject({ years: "5 yrs", tenure: "2 yrs a job", location: "Bengaluru", flags: ["Open to work"] });
    expect(facts.rows.map((r) => r.label)).toEqual(["Current", "Previous", "Education", "Skills"]);
    expect(text(facts.rows[0])).toEqual(["Product Analyst at Swiggy"]);
    expect(marked(facts.rows[0])).toEqual(["Product Analyst"]);
    expect(facts.rows[1]).toMatchObject({ more: 1 });
    expect(text(facts.rows[2])).toEqual(["B.Tech, IIT Kharagpur"]);
    /* A filter's skills first, then the role's, the rest counted; only what a filter names is marked. */
    expect(text(facts.rows[3]).slice(0, 2)).toEqual(["SQL", "A/B testing"]);
    expect(marked(facts.rows[3])).toEqual(["SQL"]);
    expect(facts.rows[3]).toMatchObject({ more: 10 });
    /* Nice-to-haves are not must-haves; a clear miss is named before one still to check. */
    expect(facts.must).toMatchObject({ met: 2, total: 4, gap: { text: "Python", kind: "missing" } });
    /* The check line: met first, then the miss, then what is still to check. */
    expect(facts.must?.items.map((i) => i.state)).toEqual(["met", "met", "missing", "to check"]);
  });

  it("marks only filter values, each once on a card, and never a company the filters don't name", () => {
    const c = person("d", {
      headline: "Equity Research Analyst at Motilal Oswal | CFA Charterholder",
      glance: {
        jobs: [{ title: "Equity Research Analyst", company: "Motilal Oswal", current: true }, { title: "Risk Analyst", company: "Kotak Securities", current: false }],
        schools: [{ school: "NMIMS Mumbai", degree: "MBA" }],
        skills: ["CFA Charterholder", "Valuation", "Financial Modeling"],
        skillCount: 3,
      },
    } as never);
    const facts = cardFactsOf(c, (t) => t, keywordsOf(["Valuation", "Analyst"]), ["Equity Research Analyst", "CFA", "MBA"], "Equity research analyst, CFA charterholder, MBA.");
    expect(facts.rows.map((r) => [r.label, marked(r)])).toEqual([
      ["Current", ["Equity Research Analyst"]],
      ["Previous", []],
      ["Education", ["MBA"]],
      ["Skills", ["CFA"]],
    ]);
    /* Already marked above: the read line repeats none of them. */
    expect(facts.read.filter((m) => m.hit)).toEqual([]);
  });

  it("never says 'not listed': the role and skills come from the headline, and empty rows are left out", () => {
    const c = person("b", {
      headline: "Platform Engineer at CRED | Terraform, Docker, Linux",
      totalYears: 0,
      result: { display: { label: "Needs more evidence", tone: "needs_evidence", note: null }, requirements: [{ text: "AWS", verdict: "unknown", importance: "must" }] } as unknown as MatchResultView,
    });
    const facts = cardFactsOf(c, (t) => t, keywordsOf(["Production experience with Terraform"]), ["Terraform"]);
    expect(facts.years).toBeNull();
    expect(facts.rows.map((r) => r.label)).toEqual(["Current", "Skills"]);
    expect(text(facts.rows[0])).toEqual(["Platform Engineer at CRED"]);
    expect(marked(facts.rows[1])).toEqual(["Terraform"]);
    expect(facts.must).toEqual({ met: 0, total: 1, gap: { text: "AWS", kind: "to check" }, items: [{ text: "AWS", state: "to check" }] });
  });

  it("has no must-have line before they are scored", () => {
    expect(cardFactsOf(person("c"), (t) => t).must).toBeNull();
  });
});

describe("marking the words the role asks for", () => {
  it("keeps the words that say something, including joined skills, and drops plain ones", () => {
    const k = keywordsOf(["4+ years hands-on experience with CI/CD and Node.js in production"]);
    expect([...k].sort()).toEqual(["ci/cd", "hands-on", "node", "node.js"]);
  });
  it("marks whole words only, keeping every character", () => {
    const marks = markText("Java, JavaScript | Go", new Set(["java"]));
    expect(marks.map((m) => m.text).join("")).toBe("Java, JavaScript | Go");
    expect(marks.filter((m) => m.hit).map((m) => m.text)).toEqual(["Java"]);
  });
  it("splits a headline into the role and the skills after the bar", () => {
    expect(headlineParts("SRE at Nykaa | AWS, Kafka · Go")).toEqual({ role: "SRE at Nykaa", skills: ["AWS", "Kafka", "Go"] });
  });
});

describe("words", () => {
  it("says what a search costs before the press", () => {
    expect(costWords("apollo", 10)).toBe("Up to 10 people, about 10 credits");
    expect(costWords("external", 20)).toBe("Up to 20 people");
    expect(costWords("database", 5)).toBe("Free, from people already in our database");
  });
  it("says how many were found and how many are new", () => {
    expect(foundLine(0, 0)).toBe("No one found yet");
    expect(foundLine(30, 25)).toBe("30 found · 25 new for you");
    expect(foundLine(30, 0)).toBe("30 found");
  });
});

describe("next new", () => {
  const order = ["a", "b", "c", "d"];
  it("goes to the next person not opened yet, coming round to the top", () => {
    expect(nextNewId(order, "b", new Set(["d"]))).toBe("d");
    expect(nextNewId(order, "c", new Set(["a", "b"]))).toBe("a");
    expect(nextNewId(order, null, new Set(["c"]))).toBe("c");
  });
  it("has nowhere to go when only the open person, or nobody, is new", () => {
    expect(nextNewId(order, "b", new Set(["b"]))).toBeNull();
    expect(nextNewId(order, "b", new Set())).toBeNull();
  });
});

describe("the Shortlisted list", () => {
  const people = [person("a", { tone: "strong" }), person("b", { tone: "good", name: "Bina Rao" }), person("c", { tone: "partial" })];
  const decisions = { a: "shortlisted", c: "rejected" } as const;

  it("lists only the people shortlisted, whatever the fit tab, and the name box still narrows it", () => {
    const on = { ...DEFAULT_SHOW, list: "shortlisted" as const, fit: "good" as const, newOnly: true };
    expect(narrowPeople(people, decisions, new Set(), on).map((c) => c.id)).toEqual(["a"]);
    expect(narrowPeople(people, decisions, new Set(), { ...on, query: "bina" })).toEqual([]);
  });

  it("keeps the waiting list as it was", () => {
    expect(narrowPeople(people, decisions, new Set(), DEFAULT_SHOW).map((c) => c.id)).toEqual(["b"]);
  });

  it("says nobody is shortlisted yet, instead of 'gone through everyone'", () => {
    const s = { failed: false, found: 3, waiting: 0, shown: 0, hasJd: true, searching: false, exhausted: false };
    expect(emptyKindOf({ ...s, list: "shortlisted", shortlisted: 0 })).toBe("no-shortlist");
    expect(emptyKindOf({ ...s, list: "shortlisted", shortlisted: 2, shown: 2 })).toBeNull();
    expect(emptyKindOf(s)).toBe("all-reviewed");
  });
});
