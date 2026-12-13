import { describe, expect, it } from "vitest";
import { changedKeys, changeLine, changesOf, defIn, fromJd, groupSummary, looksUp, mergeAgent, panelGroups, valueCount } from "../filtersPanel";
import { filterNoteOf } from "../filtersPanel";

describe("the filter panel's groups", () => {
  it("follows Weekday's order, limited to what a search reads, with More filters last", () => {
    expect(panelGroups("external").map((g) => g.id)).toEqual([
      "titles", "level", "years", "location", "skills", "companies", "industry", "colleges", "keywords", "exclude", "more",
    ]);
  });

  it("shows each source only what it can be asked (from both API references)", () => {
    const ids = (m: Parameters<typeof panelGroups>[0]) => panelGroups(m).flatMap((g) => g.filters);
    // DB-2: similar titles, places to leave out and a verified email are its own; no "More filters" of things it ignores.
    expect(ids("apollo")).toEqual(expect.arrayContaining(["exactTitles", "excludeTitles", "excludePlaces", "verifiedEmail", "size", "industry"]));
    expect(panelGroups("apollo").map((g) => g.id)).not.toContain("more");
    // What DB-2 can't search by sits together under Background (checked on each profile), with no line of explanation.
    const read = panelGroups("apollo").find((g) => g.id === "read")!;
    expect(read.label).toBe("Background");
    expect(read.filters).toEqual(expect.arrayContaining(["past", "schools"]));
    // DB-1 never shows DB-2's switches; it has past titles, function and years at the company.
    expect(ids("external")).not.toContain("exactTitles");
    expect(ids("external")).not.toContain("verifiedEmail");
    expect(ids("external")).toEqual(expect.arrayContaining(["pastTitles", "function", "currentRole", "past", "schools"]));
  });

  it("gives DB-2 its own eleven levels, and completes typed words only where the source holds values", () => {
    const level = panelGroups("apollo").find((g) => g.id === "level")!;
    const def = defIn(level, "seniority")!;
    expect(def.control.kind === "chips" && def.control.options).toEqual(
      ["Intern", "Entry level", "Senior", "Manager", "Head", "Director", "VP", "C-level", "Partner", "Founder", "Owner"],
    );
    expect(looksUp("external", "titles")).toBe(true);
    expect(looksUp("external", "past")).toBe(true);
    expect(looksUp("apollo", "past")).toBe(false);
    expect(looksUp("apollo", "industry")).toBe(true);
    expect(looksUp("database", "titles")).toBe(false);
  });

  it("shows salary and notice period only when the campaign searches our own database alone", () => {
    expect(panelGroups("database").map((g) => g.id)).toContain("salary");
    expect(panelGroups("apollo").map((g) => g.id)).not.toContain("notice");
    expect(panelGroups("both").find((g) => g.id === "more")!.filters).not.toContain("ctc");
  });
});

describe("what a group and the panel say", () => {
  const titles = panelGroups("external")[0]!;
  const years = panelGroups("external").find((g) => g.id === "years")!;
  it("sums a closed group up in a few words", () => {
    expect(groupSummary(titles, { titles: ["DevOps Engineer", "SRE", "Platform Engineer"] })).toBe("DevOps Engineer, SRE +1");
    expect(groupSummary(years, { years: [4, 10] })).toBe("4–10 yrs");
    expect(groupSummary(years, { years: [0, 25] })).toBeNull();
  });

  it("counts each value, and a range once", () => {
    expect(valueCount({ titles: ["A", "B"], years: [4, 10], cities: [] })).toBe(3);
  });

  it("marks a value from the JD only while it is still the JD's", () => {
    const base = { cities: ["Pune"] };
    expect(fromJd("cities", base, { cities: ["Pune"] })).toBe(true);
    expect(fromJd("cities", base, { cities: ["Pune", "Mumbai"] })).toBe(false);
  });
});

describe("changes between what was searched and the draft", () => {
  it("counts per value and says them as + and −", () => {
    const c = changesOf({ industry: ["Fintech"], must: ["Kubernetes", "AWS"] }, { industry: ["Fintech", "Software"], must: ["AWS"] });
    expect(c.n).toBe(2);
    expect(changeLine(c)).toBe("+ Software, − Kubernetes");
  });

  it("says a moved range as its new value, and one taken off by its name", () => {
    expect(changesOf({ years: [2, 8] }, { years: [4, 10] }).added).toEqual(["Total experience 4–10 yrs"]);
    expect(changesOf({ years: [2, 8] }, { years: [0, 25] }).removed).toEqual(["Total experience"]);
  });

  it("finds nothing when only defaults differ", () => {
    expect(changesOf({}, { years: [0, 25], titles: [] }).n).toBe(0);
  });

  it("keeps four in the line and counts the rest", () => {
    expect(changeLine(changesOf({}, { titles: ["A", "B", "C", "D", "E", "F"] }))).toBe("+ A, + B, + C, + D and 2 more");
  });
});

describe("an agent change while a draft is open", () => {
  it("puts the agent's values in and keeps the person's own edits", () => {
    const before = { cities: ["Pune"], years: [4, 8] as [number, number] };
    const after = { cities: ["Mumbai"], years: [4, 8] as [number, number] };
    const keys = changedKeys(before, after);
    expect(keys).toEqual(["cities"]);
    expect(mergeAgent({ cities: ["Pune"], titles: ["SRE"] }, after, keys)).toEqual({ cities: ["Mumbai"], titles: ["SRE"] });
  });
});

describe("the chat line for a search the panel started", () => {
  it("shows what changed, and nothing for other quiet turns", () => {
    expect(filterNoteOf("Filters changed: + iOS Developer")).toBe("Filters changed: + iOS Developer");
    expect(filterNoteOf("Search again with the filters")).toBe("Search again with the filters");
    expect(filterNoteOf("Find more people")).toBeNull();
    expect(filterNoteOf("")).toBeNull();
    expect(filterNoteOf(undefined)).toBeNull();
  });
});
