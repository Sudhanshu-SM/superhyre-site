import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";

/**
 * The search history popup the Sourcing page's header opens: the campaign's searches, one card each (who or what ran it and
 * when, where, found of asked, the first people). Filter changes are not shown in it (owner, 11 Dec 2026), but their words
 * stay pinned here for the chat and the API. The server's side is test/sourcing-exclusions-search.test.ts ("a campaign's
 * searches, one entry each") and test/search-history.test.ts.
 */

type Item = import("../searchHistory").SearchHistoryItem;

const net = vi.hoisted(() => ({
  reads: [] as Array<{ campaignId: string; resolve: (v: unknown) => void; reject: (e: unknown) => void }>,
  undos: [] as Array<{ campaignId: string; changeId: string; resolve: (v: unknown) => void; reject: (e: unknown) => void }>,
  toasts: [] as string[],
  invalidated: [] as unknown[][],
}));

const rt = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[] | undefined; cleanup?: unknown };
  const r = {
    slots: [] as Slot[],
    at: 0,
    effects: [] as Array<() => void>,
    rendering: false,
    dirty: false,
    schedule: () => {},
    useState: (initial: unknown): [unknown, (next: unknown) => void] => {
      const i = r.at++;
      if (!(i in r.slots)) r.slots[i] = { value: typeof initial === "function" ? (initial as () => unknown)() : initial };
      const s = r.slots[i]!;
      return [s.value, (next) => { s.value = typeof next === "function" ? (next as (cur: unknown) => unknown)(s.value) : next; r.schedule(); }];
    },
    useEffect: (fn: () => unknown, deps?: readonly unknown[]): void => {
      const i = r.at++;
      if (!(i in r.slots)) r.slots[i] = {};
      const s = r.slots[i]!;
      const changed = !deps || !s.deps || deps.length !== s.deps.length || deps.some((d, k) => !Object.is(d, s.deps![k]));
      if (changed) r.effects.push(() => { if (typeof s.cleanup === "function") s.cleanup(); s.cleanup = fn(); s.deps = deps; });
    },
  };
  return r;
});

vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), useState: rt.useState, useEffect: rt.useEffect }));
vi.mock("../api/client", async (orig) => ({ ...(await orig<typeof import("../api/client")>()), LIVE: true }));
vi.mock("../api/campaigns", async (orig) => ({
  ...(await orig<typeof import("../api/campaigns")>()),
  searchHistory: (campaignId: string) => new Promise((resolve, reject) => { net.reads.push({ campaignId, resolve, reject }); }),
  searchRuns: (campaignId: string) => new Promise((resolve, reject) => { net.reads.push({ campaignId, resolve, reject }); }),
  undoSearchChange: (campaignId: string, changeId: string) => new Promise((resolve, reject) => { net.undos.push({ campaignId, changeId, resolve, reject }); }),
}));
vi.mock("../toast", () => ({ useToast: () => (said: string) => { net.toasts.push(said); } }));
vi.mock("../invalidate", () => ({ invalidate: (...args: unknown[]) => { net.invalidated.push(args); } }));

const { SearchHistoryFailed, SearchHistoryPanel, SearchHistoryView, SearchHistoryWait } = await import("../SearchHistory");
const { changesOf, foundWords, howMade, startedWords, stateWords, valueWords, whenWords, whereWords, whoWhen } = await import("../searchHistory");
type Run = import("../searchHistory").SearchRun;

const src = (f: string) => readFileSync(resolve(__dirname, "..", f), "utf8");
const NOW = new Date(2026, 9, 28, 12).getTime();
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const line = (over: Partial<Item> = {}): Item => ({
  id: "41", at: hoursAgo(2), by: "Ana Rao", lever: "filters", via: null, undoes: null, undone: false, canUndo: false,
  before: { cities: ["Mumbai"], years: [3, 8], must: ["Go"] },
  after: { cities: ["Pune"], years: [3, 8], must: ["Go", "Kafka"] },
  ...over,
});
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("a change, said in the filters dialog's own words", () => {
  it("names each filter that changed as the dialog does and says its value before and after, leaving out what did not change", () => {
    expect(changesOf(line())).toEqual([
      { label: "Cities", from: "Mumbai", to: "Pune" },
      { label: "Must have", from: "Go", to: "Go, Kafka" },
    ]);
  });

  it("says a filter that was not there as not set and one that was taken off as none, years as years, and a switch as On or Off", () => {
    expect(changesOf(line({ before: null, after: { cities: ["Pune"], years: [4, 25], openToWork: true } }))).toEqual([
      { label: "Cities", from: "not set", to: "Pune" },
      { label: "Total experience", from: "not set", to: "4+ years" },
      { label: "Open to work", from: "not set", to: "On" },
    ]);
    expect(changesOf(line({ before: { cities: ["Pune"], years: [3, 8] }, after: { cities: [], years: [0, 25] } }))).toEqual([
      { label: "Cities", from: "Pune", to: "none" },
      { label: "Total experience", from: "3 to 8 years", to: "any" },
    ]);
    expect(valueWords("years", [0, 6])).toBe("up to 6 years");
    expect(valueWords("openToWork", false)).toBe("Off");
  });

  it("gives a filter the dialog does not know a readable name rather than its key", () => {
    expect(changesOf(line({ before: {}, after: { someNewFilter: ["x"] } }))).toEqual([{ label: "Some new filter", from: "not set", to: "x" }]);
  });

  it("says where searches look in the words the rest of the console uses, and nothing chosen before as the usual", () => {
    expect(changesOf(line({ lever: "sources", before: null, after: "database" }))).toEqual([
      { label: "Searches look in", from: "DB-1", to: "our DB only" },
    ]);
    expect(changesOf(line({ lever: "sources", before: "database", after: "both" }))[0]).toMatchObject({ to: "our DB, then DB-1" });
  });

  it("says who and when in plain words, where it was made when that was not the dialog, and that an Undo put something back", () => {
    expect(whoWhen(line(), NOW)).toBe("Ana Rao, 2h ago");
    expect(whoWhen(line({ by: null }), NOW)).toBe("Someone, 2h ago");
    expect(howMade(line())).toBeNull();
    expect(howMade(line({ via: "chat" }))).toBe("Asked in the chat");
    expect(howMade(line({ via: "details" }))).toBe("With the campaign's details");
    expect(howMade(line({ undoes: "40" }))).toBe("Put back");
  });
});

const run = (over: Partial<Run> = {}): Run => ({
  id: "r1", at: hoursAgo(2), finishedAt: hoursAgo(2), status: "done", started: "person", by: "Ana Rao", asked: 20, found: 7,
  bySource: { db1: 7 }, looked: ["db1"], excluded: 0, credits: 1.3, exhausted: false,
  line: "Searched Pune, 2 titles for backend engineers", problem: null,
  people: ["Asha K", "Ravi M", "Meera P", "Dev S", "Ira T"].map((name, i) => ({ id: `p${i}`, name, title: null, company: null, photo: null })),
  ...over,
});

describe("a search, said in plain words", () => {
  it("says who or what ran it, where it looked, how many it found, and when", () => {
    expect(startedWords(run())).toBe("Ana Rao");
    expect(startedWords(run({ started: "chat" }))).toBe("Ana Rao, from a chat");
    expect(startedWords(run({ started: "automated", by: null }))).toBe("Automated search");
    expect(whereWords(run({ bySource: { db1: 3, ours: 2 } }))).toBe("DB-1 and Our database");
    expect(whereWords(run({ found: 0, bySource: {}, looked: ["db2"] }))).toBe("DB-2");
    expect(foundWords(0)).toBe("No one new");
    expect(foundWords(1)).toBe("1 person");
    expect(foundWords(12)).toBe("12 people");
    const now = new Date(2026, 9, 28, 12);
    expect(whenWords(new Date(2026, 9, 28, 9, 5).toISOString(), now)).toBe("Today, 09:05");
    expect(whenWords(new Date(2026, 9, 27, 18, 30).toISOString(), now)).toBe("Yesterday, 18:30");
  });

  it("says why a search found nobody new, or why it stopped, and nothing when it went as asked", () => {
    expect(stateWords(run())).toBeNull();
    expect(stateWords(run({ found: 0, exhausted: true }))).toMatch(/already on the list/);
    expect(stateWords(run({ status: "failed", problem: "DB-1 didn't answer." }))).toBe("DB-1 didn't answer.");
    expect(stateWords(run({ status: "running" }))).toBe("Still searching");
  });
});

describe("the popup's cards", () => {
  const view = (runs: Run[]) => renderToStaticMarkup(<SearchHistoryView runs={runs} now={NOW} onClose={() => {}} />);

  it("is one card per search, newest first as the server sends them, with the first people and how many more", () => {
    const html = view([run(), run({ id: "r2", started: "automated", by: null, found: 0, people: [], exhausted: true, line: null })]);
    expect(html.match(/class="shy-card[ "]/g)).toHaveLength(2);
    const t = text(html);
    expect(t).toContain("Ana Rao");
    expect(t).toContain("Searched DB-1");
    expect(t).toContain("7 people of 20 asked");
    expect(t).toContain("Asha K, Ravi M, Meera P, Dev S, Ira T and 2 more");
    expect(t).toContain("Searched Pune, 2 titles for backend engineers");
    expect(t).toContain("Automated search");
    expect(t).toContain("already on the list");
  });

  it("says when there are no searches yet, and holds no filter changes and no Undo", () => {
    const html = view([]);
    expect(text(html)).toContain("No searches yet");
    expect(html).not.toMatch(/Undo|filter change/i);
  });

  it("has no badge, dot or underlined link, and only the console's own type sizes", () => {
    const html = view([run({ excluded: 3 })]);
    expect(html).not.toMatch(/pill|badge|dot|chip|hp-link/i);
    expect(src("searchHistory.css")).not.toMatch(/font-size|border-radius: *99|border-radius: *50%|text-decoration: *underline/);
  });
});

/* ── a tiny runtime, as jobDescriptionPanel.test.ts has: no DOM, so the hooks are run by hand ── */

type El = { type: unknown; props: Record<string, any> };

function mount<P, R>(component: (props: P) => R, first: P) {
  let tree: R | undefined;
  const pump = () => {
    if (rt.rendering) { rt.dirty = true; return; }
    rt.rendering = true;
    try {
      do {
        rt.dirty = false; rt.at = 0; rt.effects = [];
        tree = component(first);
        for (const run of rt.effects) run();
      } while (rt.dirty);
    } finally { rt.rendering = false; }
  };
  rt.slots = [];
  rt.schedule = pump;
  pump();
  return { get tree() { return tree as R; }, unmount() { for (const s of rt.slots) if (s && typeof s.cleanup === "function") { s.cleanup(); s.cleanup = undefined; } } };
}

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };

function panel() {
  const seen = { closed: 0 };
  const m = mount(SearchHistoryPanel, { campaignId: "c1", onClose: () => { seen.closed += 1; } });
  return { get closed() { return seen.closed; }, get el() { return m.tree as unknown as El; }, unmount: m.unmount };
}

beforeEach(() => { net.reads.length = 0; net.undos.length = 0; net.toasts.length = 0; net.invalidated.length = 0; });

describe("the popup, as the server answers", () => {
  it("waits with the real title while the searches are read, then shows them", async () => {
    const p = panel();
    expect(p.el.type).toBe(SearchHistoryWait);
    expect(net.reads.map((r) => r.campaignId)).toEqual(["c1"]);
    net.reads[0]!.resolve([run()]);
    await settle();
    expect(p.el.type).toBe(SearchHistoryView);
    expect(p.el.props.runs).toHaveLength(1);
    p.unmount();
  });

  it("says they could not be read, never that there are none, with a way to ask again", async () => {
    const p = panel();
    net.reads[0]!.reject(new ApiError(404, "not_found", "Not found."));
    await settle();
    expect(p.el.type).toBe(SearchHistoryFailed);
    p.el.props.onRetry();
    await settle();
    expect(net.reads).toHaveLength(2);
    net.reads[1]!.resolve([]);
    await settle();
    expect(p.el.type).toBe(SearchHistoryView);
    p.unmount();
  });
});

describe("where the button sits", () => {
  it("is an icon button at the far right of the Sourcing page's header, and reads nothing until pressed", () => {
    const page = src("sourcingSection/SourcingPage.tsx");
    expect(page).toContain("end={<SearchHistoryButton campaignId={campaignId} iconOnly />}");
    const popup = src("SearchHistory.tsx");
    expect(popup).toContain('aria-label="Search history" title="Search history"');
    // The panel is the dialog's content, so it is made when the popup opens and the list is asked for then.
    expect(popup).toMatch(/<Dialog open=\{open\}[^>]*>\s*<SearchHistoryPanel/);
  });

  it("asks the server where the server's routes are", async () => {
    const real = await vi.importActual<typeof import("../api/campaigns")>("../api/campaigns");
    expect(typeof real.searchRuns).toBe("function");
    expect(src("api/campaigns.ts")).toContain('"GET", `/v1/campaigns/${id}/searches`');
    expect(src("api/campaigns.ts")).toContain('"GET", `/v1/campaigns/${id}/search-history`');
    expect(src("api/campaigns.ts")).toContain('"POST", `/v1/campaigns/${id}/search-history/${changeId}/undo`');
  });
});
