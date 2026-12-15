import { describe, expect, it } from "vitest";
import { canRetry, troubleWords, type SearchTrouble } from "../SourceProblemDialog";

const ALL: SearchTrouble[] = [
  { why: "off" }, { why: "refused" }, { why: "ran_out" }, { why: "daily" }, { why: "unreachable" }, { why: "failed", error: "Stopped." },
];

describe("the pop-up said when a search could not get people from its source", () => {
  it("never names a source or a vendor, for a search or automated search", () => {
    for (const t of ALL) {
      for (const from of ["search", "auto"] as const) {
        const w = troubleWords(t, from);
        expect(w.title.length).toBeGreaterThan(0);
        expect(`${w.title} ${w.body}`).not.toMatch(/crustdata|apollo|apify|provider|api key|token|credits?\b/i);
      }
    }
  });

  it("says how many people the search still found in your own database", () => {
    expect(troubleWords({ why: "off", found: 3 }, "search").body).toMatch(/found 3 new people there/);
    expect(troubleWords({ why: "refused", found: 1 }, "search").body).toMatch(/found 1 new person there/);
    expect(troubleWords({ why: "off" }, "search").body).toMatch(/found no one new there/);
  });

  it("offers Try again only where trying again can help", () => {
    expect(ALL.filter(canRetry).map((t) => t.why)).toEqual(["unreachable", "failed"]);
  });

  it("says a stopped search in the run's own words", () => {
    expect(troubleWords({ why: "failed", error: "I couldn't reach the place I find people just now." }, "search").body)
      .toBe("I couldn't reach the place I find people just now.");
    expect(troubleWords({ why: "failed" }, "search").body).toMatch(/stopped before it finished/);
  });
});
