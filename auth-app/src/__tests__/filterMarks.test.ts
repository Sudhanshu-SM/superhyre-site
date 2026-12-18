import { describe, expect, it } from "vitest";
import { filterTermsOf, splitByTerms, termsFoundIn } from "../filterMarks";
import { markText } from "../sourcingSection/model/card";

describe("filter marks", () => {
  it("reads only filters a profile can show, never exclusions, levels or ranges", () => {
    expect(
      filterTermsOf({
        keywords: ["CFA", "cfa", " "],
        must: ["Valuation"],
        current: ["Goldman Sachs"],
        exclude: ["PHP"],
        excludeKeywords: ["intern"],
        seniority: ["Senior"],
        years: [3, 8],
        openToWork: true,
        cities: ["Mumbai"],
      }),
    ).toEqual(["CFA", "Valuation", "Goldman Sachs", "Mumbai"]);
  });

  it("marks a term only as a whole word, any case", () => {
    const terms = ["CFA", "CA"];
    expect(splitByTerms("Analyst | CFA Charterholder", terms)).toEqual([{ text: "Analyst | " }, { text: "CFA", term: "CFA" }, { text: " Charterholder" }]);
    expect(splitByTerms("CFAB holder, Kafka, CAD", terms).some((p) => p.term)).toBe(false);
    expect(splitByTerms("passed cfa level ii", terms)[1]).toEqual({ text: "cfa", term: "CFA" });
  });

  it("matches a phrase together, longest first, across extra spaces", () => {
    const terms = ["Goldman Sachs", "Goldman Sachs Asset Management", "Spring Boot"];
    expect(splitByTerms("At Goldman Sachs Asset Management", terms)[1]).toEqual({ text: "Goldman Sachs Asset Management", term: "Goldman Sachs Asset Management" });
    expect(splitByTerms("Spring  Boot and Spring", terms)[0]).toEqual({ text: "Spring  Boot", term: "Spring Boot" });
    expect(splitByTerms("Spring and Boot", terms).some((p) => p.term)).toBe(false);
  });

  it("keeps symbols in terms (C++, Node.js)", () => {
    expect(splitByTerms("C++ and Node.js.", ["C++", "Node.js"]).filter((p) => p.term).map((p) => p.text)).toEqual(["C++", "Node.js"]);
  });

  it("names the terms found, in the filters' order", () => {
    expect(termsFoundIn(["FRM, CFA Level II", "Mumbai"], ["CFA", "Valuation", "FRM", "Mumbai"])).toEqual(["CFA", "FRM", "Mumbai"]);
  });

  it("on a card line, a filter value is marked over the role's own words", () => {
    const marks = markText("Equity Research Analyst, CFA", new Set(["analyst", "cfa"]), ["CFA"]);
    expect(marks.find((m) => m.text === "CFA")).toEqual({ text: "CFA", hit: true, filter: "CFA" });
    expect(marks.find((m) => m.text.includes("Analyst"))?.filter).toBeUndefined();
  });
});

describe("the judge's key points", () => {
  it("are the judge's own when it named them, else the short quotes of met verdicts", async () => {
    const { keyPointsOf } = await import("../liveCandidate");
    expect(keyPointsOf({ verdicts: [], highlights: ["CFA Charterholder"] })).toEqual(["CFA Charterholder"]);
    expect(
      keyPointsOf({
        verdicts: [
          { verdict: "met", evidence: "Built 40 company models" },
          { verdict: "met", evidence: "Covering consumer staples across twelve large listed companies in India" },
          { verdict: "partial", evidence: "Python" },
          { verdict: "met", evidence: "Motilal Oswal … CFA" },
        ],
      }),
    ).toEqual(["Built 40 company models"]);
    expect(keyPointsOf(null)).toEqual([]);
  });

  it("on a card, a key point gets the lighter mark and a filter value the deeper one", async () => {
    const { cardFactsOf } = await import("../sourcingSection/model/card");
    const c = {
      id: "k", name: "Pooja Verma", headline: "Equity Research Analyst at Motilal Oswal", location: "Mumbai", jobs: [], schools: [],
      skills: {}, totalYears: 5, avgTenure: 2, openToWork: false, keyPoints: ["40 company models"],
      glance: { jobs: [{ title: "Equity Research Analyst", company: "Motilal Oswal", current: true }], schools: [], skills: ["CFA", "Valuation"], skillCount: 2 },
    } as never;
    const facts = cardFactsOf(c, (t) => t, new Set(), ["CFA"], "Built 40 company models, CFA charterholder.");
    expect(facts.read.filter((m) => m.hit).map((m) => [m.text, m.point ? "point" : "filter"])).toEqual([["40 company models", "point"]]);
    expect(facts.rows.find((r) => r.label === "Skills")?.items[0]).toEqual([{ text: "CFA", hit: true, filter: "CFA" }]);
  });
});
