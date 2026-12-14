import { describe, expect, it } from "vitest";
import { toCSV } from "../exportTable";
import { overviewFixture } from "../analyticsFixtures";
import { DEFAULT_FILTERS } from "../analyticsFilters";
import type { OverviewAnalytics } from "../api/analytics";
import {
  changeLine,
  csvName,
  emptyCopy,
  funnelRows,
  biggestDrop,
  stepRate,
  ratioDetail,
  ratioText,
  toRatio,
  weeklyTable,
} from "../analyticsView";

const f = DEFAULT_FILTERS;

describe("a share of fewer than 5 is a count, never a percentage", () => {
  it("builds the ratio the way the API does", () => {
    expect(toRatio(1, 4)).toEqual({ n: 1, of: 4, rate: null, smallN: true });
    expect(toRatio(2, 5)).toEqual({ n: 2, of: 5, rate: 40, smallN: false });
    expect(toRatio(0, 0)).toEqual({ n: 0, of: 0, rate: null, smallN: true });
  });

  it("says 1 of 4, not 25%", () => {
    expect(ratioText(toRatio(1, 4))).toBe("1 of 4");
    expect(ratioText(toRatio(9, 42))).toBe("21%");
    expect(ratioText(toRatio(0, 0))).toBe("–");
    expect(ratioText(null)).toBe("–");
  });

  it("holds even when a share arrives with a rate attached but too few behind it", () => {
    expect(ratioText({ n: 1, of: 4, rate: 25, smallN: false })).toBe("1 of 4");
    expect(ratioText({ n: 3, of: 4, rate: 75, smallN: true })).toBe("3 of 4");
    // never above 100
    expect(ratioText({ n: 9, of: 6, rate: 150, smallN: false })).toBe("100%");
  });

  it("adds the counts beside a percentage, and nothing beside a count", () => {
    expect(ratioDetail(toRatio(9, 42))).toBe("9 of 42");
    expect(ratioDetail(toRatio(1, 4))).toBe("");
  });
});

describe("words for numbers", () => {
  it("compares with the period before in a sentence", () => {
    expect(changeLine(14, 2, { days: 30 })).toBe("12 more than the 30 days before");
    expect(changeLine(3, 9, { days: 7 })).toBe("6 fewer than the 7 days before");
    expect(changeLine(4, 4, { days: 90 })).toBe("Same as the 90 days before");
    expect(changeLine(4, 1, { kind: "custom", from: "2026-09-01", to: "2026-09-30" })).toBe("3 more than the 30 days before");
  });
});

describe("empty states are calm and say what to do", () => {
  const reasons = ["no_campaigns", "no_activity", null] as const;

  it("never says No data, never apologises, and always has a sentence", () => {
    for (const reason of reasons) {
      const c = emptyCopy(reason, { days: 30 });
      const all = `${c.head} ${c.text}`;
      expect(all, String(reason)).not.toMatch(/no data|sorry|oops|error|failed|empty/i);
      expect(c.head.length).toBeGreaterThan(3);
      expect(c.text.length).toBeGreaterThan(20);
    }
  });

  it("uses the spec's own sentences", () => {
    expect(emptyCopy("no_campaigns", { days: 30 }).head).toBe("Nothing to measure yet");
    expect(emptyCopy("no_campaigns", { days: 30 }).text).toBe("Start a campaign and this page fills in as people move through it.");
    expect(emptyCopy("no_campaigns", { days: 30 }).action?.label).toBe("Start a campaign");
    expect(emptyCopy("no_activity", { days: 30 }).head).toBe("A quiet stretch");
    expect(emptyCopy("no_activity", { days: 30 }).text).toContain("Nothing moved in the last 30 days.");
    expect(emptyCopy("no_activity", { days: 30 }).action).toBeNull();
  });
});

describe("the funnel", () => {
  /** The live workspace that showed 24% beside 591 and 223: the API's rates count other populations on purpose. */
  const LIVE_LIKE: OverviewAnalytics["funnel"] = {
    cohort: { from: "2026-09-14", to: "2026-10-13" },
    steps: [
      { id: "found", label: "Found", n: 591 },
      { id: "shortlisted", label: "On the shortlist", n: 223 },
      { id: "contacted", label: "Contacted", n: 103 },
      { id: "replied", label: "Replied", n: 37 },
      { id: "interviewing", label: "Interviewing", n: 23 },
      { id: "hired", label: "Hired", n: 4 },
    ],
    rates: [
      { id: "kept", label: "Kept after search", ...toRatio(140, 591) },
      { id: "reachedOut", label: "Reached out to", ...toRatio(103, 223) },
      { id: "replied", label: "Replied", ...toRatio(37, 103) },
      { id: "interviewing", label: "Moved to interview", ...toRatio(20, 103) },
      { id: "hired", label: "Hired", ...toRatio(4, 23) },
    ],
  };

  it("gives each step its level, and the share of the step before that reached it", () => {
    const rows = funnelRows(overviewFixture(f).funnel);
    expect(rows.map((r) => r.label)).toEqual(["Found", "Shortlisted (ever)", "Contacted", "Replied", "Interviewing", "Hired"]);
    expect(rows[0]!.share).toBe(1);
    expect(rows[5]!.share).toBeCloseTo(3 / 80);
    expect(rows[0]!.fromPrev).toBeNull();
    expect(stepRate(rows[0]!)).toBe("–");
    expect(stepRate(rows[1]!)).toBe("51%"); // 41 of 80
  });

  it("prints, under every step, this count over the one before it: the two numbers the page shows", () => {
    const rows = funnelRows(LIVE_LIKE);
    expect(rows.map((r) => stepRate(r))).toEqual(["–", "38%", "46%", "36%", "62%", "17%"]);
    // the two the owner's screenshot got wrong: 223 of 591 is 38 (not 24), 23 of 37 is 62 (not 19)
    expect(stepRate(rows[1]!)).not.toBe("24%");
    expect(stepRate(rows[4]!)).not.toBe("19%");
  });

  it("agrees with its own counts for any funnel: a printed percent is round(next / previous * 100)", () => {
    const shapes = [
      [591, 223, 103, 37, 23, 4],
      [80, 41, 30, 12, 7, 3],
      [10, 9, 9, 1, 1, 0],
      [5, 5, 5, 5, 5, 5],
      [1200, 960, 17, 16, 3, 2],
      [0, 0, 0, 0, 0, 0],
      [100, 40, 60, 10, 12, 2], // a step that is bigger than the one before it: never above 100%
    ];
    const ids = ["found", "shortlisted", "contacted", "replied", "interviewing", "hired"];
    for (const counts of shapes) {
      const funnel: OverviewAnalytics["funnel"] = {
        cohort: { from: "", to: "" },
        steps: counts.map((n, i) => ({ id: ids[i]!, label: ids[i]!, n })),
        rates: [],
      };
      const rows = funnelRows(funnel);
      for (let i = 1; i < rows.length; i += 1) {
        const prev = counts[i - 1]!;
        const n = Math.min(counts[i]!, prev);
        const printed = stepRate(rows[i]!);
        if (prev === 0) expect(printed, `${counts} @${i}`).toBe("–");
        else if (prev < 5) expect(printed, `${counts} @${i}`).toBe(`${n} of ${prev}`);
        else expect(printed, `${counts} @${i}`).toBe(`${Math.round((n / prev) * 100)}%`);
      }
    }
  });

  it("keeps the API's own rate for the tooltip only where it counts a different population, with its definition", () => {
    const rows = funnelRows(LIVE_LIKE);
    // contacted: 103 of 223 either way, so there is nothing to explain
    expect(rows[2]!.cohort).toBeNull();
    // shortlisted: 140 of 591 were found AND kept; 223 includes people added another way
    expect(rows[1]!.cohort?.ratio).toMatchObject({ n: 140, of: 591 });
    expect(rows[1]!.cohort?.text).toContain("140 of 591");
    expect(rows[1]!.cohort?.text).toContain("added another way");
    // interviewing: 20 of the 103 contacted
    expect(rows[4]!.cohort?.ratio).toMatchObject({ n: 20, of: 103 });
    expect(rows[4]!.cohort?.text).toContain("contacted");
  });

  it("says a small step as a count, and names the biggest drop among steps with 5 or more behind them", () => {
    const o = overviewFixture(f);
    o.funnel.steps = o.funnel.steps.map((s) => (s.id === "hired" ? { ...s, n: 3 } : s.id === "interviewing" ? { ...s, n: 4 } : s));
    const rows = funnelRows(o.funnel);
    expect(stepRate(rows[5]!)).toBe("3 of 4");
    expect(biggestDrop(funnelRows(LIVE_LIKE))).toBe("Biggest drop: interviewing to hired.");
    expect(biggestDrop(funnelRows({ ...LIVE_LIKE, steps: LIVE_LIKE.steps.map((s) => ({ ...s, n: 2 })) }))).toBeNull();
  });
});

describe("CSV from the rows on the page", () => {
  it("is the weeks table: moved to interview and hired, by the day each week starts", () => {
    const t = weeklyTable([{ start: "2026-10-05T00:00:00Z", interviews: 3, hires: 1 }]);
    expect(t.headers).toEqual(["Starting", "Moved to interview", "Hired"]);
    expect(t.rows[0]).toEqual(["2026-10-05", 3, 1]);
    expect(toCSV(t).replace(/^\uFEFF/, "").split("\r\n")[0]).toBe("Starting,Moved to interview,Hired");
  });

  it("names the file by page and period", () => {
    expect(csvName("overview-trend", f)).toBe("overview-trend-last-30-days.csv");
    expect(csvName("Pipeline: waiting", { period: { kind: "custom", from: "2026-09-01", to: "2026-09-30" } })).toBe("pipeline-waiting-2026-09-01-to-2026-09-30.csv");
  });
});
