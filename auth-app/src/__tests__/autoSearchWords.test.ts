import { describe, expect, it } from "vitest";
import type { AutoSearchStatus } from "../api/autoSearch";
import { chipWords, creditWords, foundOnOwnLines, foundWords, hoursWords, markWords, sinceWords, splitSince, statusLine, whenWords } from "../autoSearchWords";

const NOW = new Date(2026, 11, 5, 11, 0);
const st = (over: Partial<AutoSearchStatus>): AutoSearchStatus => ({ state: "on", newToday: 0, nextAt: null, reason: null, agentId: "w1", ...over });

describe("automated search in words", () => {
  it("says when the next search is, today, tomorrow or on a day", () => {
    expect(whenWords(new Date(2026, 11, 5, 15, 0).toISOString(), NOW)).toBe("3 pm");
    expect(whenWords(new Date(2026, 11, 5, 15, 30).toISOString(), NOW)).toBe("3:30 pm");
    expect(whenWords(new Date(2026, 11, 6, 9, 0).toISOString(), NOW)).toBe("tomorrow 9 am");
    expect(whenWords(new Date(2026, 11, 8, 9, 0).toISOString(), NOW)).toBe("Tuesday 9 am");
    expect(whenWords(null, NOW)).toBeNull();
  });

  it("gives the mark's hover text for each state, and nothing when off", () => {
    expect(markWords(null)).toBeNull();
    expect(markWords(st({ state: "off" }))).toBeNull();
    expect(markWords(st({ state: "searching", newToday: 8 }), NOW)).toBe("Searching now · 8 found today");
    expect(markWords(st({ newToday: 8, nextAt: new Date(2026, 11, 5, 15).toISOString() }), NOW)).toBe("On · next search around 3 pm · 8 found today");
    expect(markWords(st({ state: "resting", reason: "15 people are waiting for review." }), NOW)).toBe(
      "Resting: 15 people are waiting for you. It starts again when you review.",
    );
    expect(markWords(st({ state: "exhausted" }), NOW)).toBe("Searched everywhere your filters allow. Widen the search?");
    expect(markWords(st({ state: "paused", reason: "Paused by you." }), NOW)).toBe("Paused");
  });

  it("gives the Sourced page's line and the header chip's lead", () => {
    expect(statusLine(st({ state: "off" }))).toBeNull();
    expect(statusLine(st({ newToday: 3, nextAt: new Date(2026, 11, 5, 13).toISOString() }), NOW)).toBe(
      "Automated search on · 3 found today · next look 1 pm",
    );
    // Not "searching" while it only waits for the next look: the words say what it is doing now.
    expect(statusLine(st({ state: "searching", newToday: 2 }), NOW)).toBe("Automated search is looking now · 2 found today");
    expect(statusLine(st({ state: "paused", newToday: 0 }), NOW)).toBe("Automated search paused");
    expect(chipWords(st({ newToday: 8 }))).toBe("8 found today");
    expect(chipWords(st({ newToday: 0 }))).toBeNull();
    expect(chipWords(st({ state: "off", newToday: 4 }))).toBeNull();
  });

  it("says the cost and the hours", () => {
    expect(creditWords(1)).toBe("About 1 credit a week at this pace");
    expect(creditWords(3)).toBe("About 3 credits a week at this pace");
    expect(hoursWords({ days: "weekdays", from: "09:00", to: "19:00" })).toBe("Mon–Fri · 9 am – 7 pm");
    expect(hoursWords({ days: "daily", from: "08:30", to: "12:00" })).toBe("Every day · 8:30 am – 12 pm");
  });

  it("captions only what automated search found, by place, without naming a vendor", () => {
    expect(foundWords({ foundOnOwn: false, source: "crustdata" })).toBeNull();
    expect(foundWords({ foundOnOwn: true, source: "crustdata" })).toBe("Found on its own · DB-1");
    expect(foundWords({ foundOnOwn: true, source: "apollo" })).toBe("Found on its own · DB-2");
    expect(foundWords({ foundOnOwn: true, source: "ours" })).toBe("Found on its own · our pool");
    expect(foundWords({ foundOnOwn: true, source: "?" })).toBe("Found on its own");
  });

  it("puts what it found since the last look first, keeping each part's order", () => {
    const list = [
      { id: "a" },
      { id: "b", foundVia: "Found on its own · DB-1", foundAt: 200 },
      { id: "c", foundVia: "Found on its own · DB-1", foundAt: 50 },
      { id: "d", foundAt: 300 },
      { id: "e", foundVia: "Found on its own · DB-2", foundAt: 400 },
    ];
    const { fresh, earlier } = splitSince(list, 100);
    expect(fresh.map((x) => x.id)).toEqual(["b", "e"]);
    expect(earlier.map((x) => x.id)).toEqual(["a", "c", "d"]);
    expect(splitSince(list, null).fresh).toEqual([]);
    expect(sinceWords(8, new Date().setHours(11, 40, 0, 0))).toBe("8 new since you last looked, 11:40 am");
  });

  it("writes the Overview's week by place, biggest first", () => {
    expect(foundOnOwnLines(undefined)).toEqual([]);
    expect(
      foundOnOwnLines([
        { source: "ours", found: 2, strong: 1 },
        { source: "crustdata", found: 9, strong: 3 },
        { source: "apollo", found: 0, strong: 0 },
      ]),
    ).toEqual(["9 from DB-1, 3 strong fits", "2 from our pool, 1 strong fit"]);
  });
});

describe("the settings' footer", () => {
  it("says the state in a few words", async () => {
    const { shortWords } = await import("../autoSearchWords");
    expect(shortWords(null)).toBe("Off");
    expect(shortWords(st({ nextAt: new Date(2026, 11, 5, 15, 30).toISOString() }), NOW)).toBe("Next around 3:30 pm");
    expect(shortWords(st({ state: "resting", reason: "27 people are waiting for you." }))).toBe("Resting · 27 waiting");
    expect(shortWords(st({ state: "exhausted" }))).toBe("Used every search");
  });
});
