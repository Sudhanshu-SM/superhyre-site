import { describe, expect, it } from "vitest";
import { againstBefore, summaryLine } from "../analyticsView";
import { nextSort, shapeRows } from "../analyticsKit";

describe("the one line under a page's title is plain and factual", () => {
  it("says the period, what it is about, and the figures, with no personality", () => {
    expect(summaryLine({ kind: "days", days: 30 }, "all campaigns", ["5 hires", "46 replies", "30 moved to interview"])).toBe(
      "30 days, all campaigns. 5 hires, 46 replies, 30 moved to interview.",
    );
    expect(summaryLine({ kind: "custom", from: "2026-09-14", to: "2026-10-13" }, "Staff Platform Engineer", ["146 emails"])).toBe(
      "14 Sep to 13 Oct, Staff Platform Engineer. 146 emails.",
    );
  });

  it("is only the period and the scope when there are no figures yet", () => {
    expect(summaryLine({ kind: "days", days: 7 }, "all campaigns", [])).toBe("7 days, all campaigns.");
    expect(summaryLine({ kind: "days", days: 7 }, "all campaigns", ["", ""])).toBe("7 days, all campaigns.");
  });

  it("never cheers: no exclamation, no 'on a roll'", () => {
    const line = summaryLine({ kind: "days", days: 30 }, "all campaigns", ["12 moved to interview", "2 hires"]);
    expect(line).not.toMatch(/!|roll|great|well done|along the way/i);
  });

  it("says how a figure moved in a few plain words", () => {
    expect(againstBefore(5, 1)).toBe("4 more than before");
    expect(againstBefore(1, 5)).toBe("4 fewer than before");
    expect(againstBefore(3, 3)).toBe("Same as before");
  });
});

describe("a table that sorts, and a list in a window: search and sort", () => {
  const rows = [
    { name: "Meera Pillai", n: 12 },
    { name: "Anand Sethi", n: 6 },
    { name: "Fn3 Owner", n: 7 },
    { name: "Mira Rao", n: 12 },
  ];
  type Row = (typeof rows)[number];
  const cols = [
    { id: "name", sort: (r: Row) => r.name.toLowerCase() },
    { id: "n", right: true, sort: (r: Row) => r.n },
  ];
  const text = (r: Row) => r.name;

  it("keeps every row when nothing is typed, in the order it came", () => {
    expect(shapeRows(rows, cols, "  ", null, text).map((r) => r.name)).toEqual(rows.map((r) => r.name));
  });

  it("searches case-insensitively, anywhere in the words", () => {
    expect(shapeRows(rows, cols, "MI", null, text).map((r) => r.name)).toEqual(["Mira Rao"]);
    expect(shapeRows(rows, cols, "e", null, text).map((r) => r.name)).toEqual(["Meera Pillai", "Anand Sethi", "Fn3 Owner"]);
    expect(shapeRows(rows, cols, "zzz", null, text)).toEqual([]);
  });

  it("sorts numbers as numbers and words as words, both ways", () => {
    expect(shapeRows(rows, cols, "", { col: "n", dir: "desc" }, text).map((r) => r.n)).toEqual([12, 12, 7, 6]);
    expect(shapeRows(rows, cols, "", { col: "n", dir: "asc" }, text).map((r) => r.n)).toEqual([6, 7, 12, 12]);
    expect(shapeRows(rows, cols, "", { col: "name", dir: "asc" }, text).map((r) => r.name)).toEqual(["Anand Sethi", "Fn3 Owner", "Meera Pillai", "Mira Rao"]);
  });

  it("never changes the list it was given", () => {
    const before = rows.map((r) => r.name);
    shapeRows(rows, cols, "", { col: "name", dir: "desc" }, text);
    expect(rows.map((r) => r.name)).toEqual(before);
  });

  it("starts a column the way it reads best and flips on the second press", () => {
    expect(nextSort(cols, null, "name")).toEqual({ col: "name", dir: "asc" });
    expect(nextSort(cols, null, "n")).toEqual({ col: "n", dir: "desc" });
    expect(nextSort(cols, { col: "n", dir: "desc" }, "n")).toEqual({ col: "n", dir: "asc" });
    expect(nextSort(cols, { col: "n", dir: "asc" }, "name")).toEqual({ col: "name", dir: "asc" });
  });
});
