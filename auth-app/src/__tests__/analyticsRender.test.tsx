import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyBlock, OverviewBody } from "../AnalyticsPages";
import { overviewFixture } from "../analyticsFixtures";
import { DEFAULT_FILTERS, type Filters } from "../analyticsFilters";
import { emptyCopy, toRatio } from "../analyticsView";
import type { Envelope } from "../api/analytics";

const f: Filters = DEFAULT_FILTERS;
const quiet: Filters = { ...DEFAULT_FILTERS, period: { kind: "days", days: 7 } };
const art = (html: string) => (html.match(/class="ea"/g) ?? []).length;
const ghosts = (html: string, kind?: string) =>
  (html.match(new RegExp(`data-ghost="${kind ?? "[a-z]+"}"`, "g")) ?? []).length;
const empty = <T extends Envelope>(d: T, reason: Envelope["emptyReason"]): T => ({ ...d, empty: true, emptyReason: reason });
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const count = (html: string, cls: string) => (html.match(new RegExp(`class="${cls}[ "]`, "g")) ?? []).length;
/** The funnel's rows as [label, count, share] in the order drawn. */
const funnel = (html: string) =>
  [...html.matchAll(/<li[^>]*><span class="anc-hb-l"><span class="an-cut">([^<]+)<\/span>.*?<span class="anc-hb-n">([^<]*)(?:<span class="anc-hb-share">([^<]*)<\/span>)?<\/span><\/li>/g)]
    .map((m) => [m[1], m[2], m[3] ?? null] as const);
/** What a page must not carry any more: chips, icons, rings, rainbows, sparkles, mini charts, gauges. */
const decoration = /an-chip|an-tile|anc-ring|anc-mf|anc-ds|anc-wb|anc-ln|an-pc\b|an-cc\b|tn-(found|short|reach|replied|int|hired|passed)|<svg/;

describe("Overview", () => {
  it("is three figures, the funnel as bars, and a short table of the weeks, and nothing else", () => {
    const html = renderToStaticMarkup(<OverviewBody data={overviewFixture(f)} filters={f} />);
    for (const label of ["Hires", "Moved to interview", "Replies"]) expect(html).toContain(`<dt>${label}</dt>`);
    expect(count(html, "an-kpis")).toBe(1);
    expect((html.match(/<dt>/g) ?? []).length).toBe(3);
    // the figure, then what it is out of and how it moved, once, in plain words
    expect(html).toContain("<dd>3</dd>");
    expect(words(html)).toContain("of 8 planned · 2 more than before");
    // the funnel: six plain bars, the hired one orange and no other
    expect(count(html, "anc-hb")).toBe(1);
    expect(funnel(html)).toHaveLength(6);
    expect((html.match(/class="is-accent"/g) ?? []).length).toBe(1);
    // the weeks as a table, the latest first, and the rest behind a link
    expect(words(html)).toContain("By week");
    expect(words(html)).toContain("Week of");
    expect(words(html)).toContain("(so far)");
    expect(words(html)).toContain("Details");
    expect(words(html)).toContain("CSV");
    // no decoration, no picture, no ghost, no worth-a-look on the page itself
    expect(html).not.toMatch(decoration);
    expect(art(html)).toBe(0);
    expect(ghosts(html)).toBe(0);
    expect(words(html)).not.toContain("Worth a look");
    expect(html).not.toMatch(/class="[^"]*(vz-chip|vz-dot|status-pill|donut)/);
  });

  it("prints every funnel step's share as that step's count over the one before it, whatever the API's own rates say", () => {
    const o = overviewFixture(f);
    o.funnel.steps = [
      { id: "found", label: "Found", n: 591 },
      { id: "shortlisted", label: "On the shortlist", n: 223 },
      { id: "contacted", label: "Contacted", n: 103 },
      { id: "replied", label: "Replied", n: 37 },
      { id: "interviewing", label: "Interviewing", n: 23 },
      { id: "hired", label: "Hired", n: 4 },
    ];
    // the API's own rates count other populations (found AND kept; interviewed AND contacted)
    o.funnel.rates = [
      { id: "kept", label: "Kept after search", ...toRatio(140, 591) },
      { id: "reachedOut", label: "Reached out to", ...toRatio(103, 223) },
      { id: "replied", label: "Replied", ...toRatio(37, 103) },
      { id: "interviewing", label: "Moved to interview", ...toRatio(20, 103) },
      { id: "hired", label: "Hired", ...toRatio(4, 23) },
    ];
    const html = renderToStaticMarkup(<OverviewBody data={o} filters={f} />);
    const rows = funnel(html);
    expect(rows.map((r) => r[1])).toEqual(["591", "223", "103", "37", "23", "4"]);
    expect(rows.map((r) => r[2])).toEqual([null, "38%", "46%", "36%", "62%", "17%"]); // not 24% of "kept after search"
    // the API's own figures are kept, for the tooltip, with what they count
    expect(html).toContain("140 of 591");
  });

  it("says nothing to measure yet, once, as a banner over the ghost of the page, instead of a strip of zeros", () => {
    const html = renderToStaticMarkup(<OverviewBody data={empty(overviewFixture(f), "no_campaigns")} filters={f} />);
    expect(words(html)).toContain("Nothing to measure yet");
    expect(words(html)).toContain("Start a campaign and this page fills in as people move through it.");
    expect(html.match(/href="#\/campaigns"/g)?.length).toBe(1); // the one way forward, said once
    expect(art(html)).toBe(1);
    expect(ghosts(html, "bars")).toBe(1);
    expect(ghosts(html, "table")).toBe(1);
    expect(count(html, "an-kpis")).toBe(0); // no strip of dashes over a page with nothing in it
    expect(html).toContain("Shortlist someone and the funnel fills in.");
    expect(html).not.toContain("<dd>0</dd>");
    expect(html).not.toMatch(/No data/i);
  });

  it("says a quiet stretch when campaigns exist and nothing moved, with the ghost of each card", () => {
    const html = renderToStaticMarkup(<OverviewBody data={overviewFixture(quiet)} filters={quiet} />);
    expect(words(html)).toContain("A quiet stretch");
    expect(words(html)).toContain("Nothing moved in the last 7 days.");
    expect(art(html)).toBe(1);
    expect(ghosts(html, "bars")).toBe(1);
  });

  it("offers a longer range, never a create action, when a card is empty but the page is not", () => {
    const o = overviewFixture(quiet);
    const d = { ...o, empty: false, emptyReason: null, tiles: overviewFixture(f).tiles };
    const html = renderToStaticMarkup(<OverviewBody data={d} filters={quiet} />);
    expect(words(html)).toContain("Nothing in the last 7 days.");
    expect(html).toContain("Show 90 days");
    expect(html).toContain("days=90");
    expect(art(html)).toBe(0);
  });
});

describe("the shared empty block", () => {
  it("is the app's own empty-state markup: title, sentence, one action, the picture once", () => {
    const html = renderToStaticMarkup(<EmptyBlock copy={emptyCopy("no_campaigns", { days: 30 })} />);
    expect(html).toContain("es is-empty");
    expect(html).toContain('class="es-t t-title-sm"');
    expect(html).toContain('class="ct-btn es-act"');
    expect(art(html)).toBe(1);
  });
});

describe("the pages' source", () => {
  const read = (file: string) => readFileSync(resolve(__dirname, "..", file), "utf8");
  it("draws the one picture in one place, and never in a chart", () => {
    expect(read("AnalyticsPages.tsx").match(/<EmptyArt /g)?.length).toBe(1);
    expect(read("AnalyticsCharts.tsx")).not.toContain("EmptyArt");
    expect(read("analyticsKit.tsx")).not.toContain("EmptyArt");
    expect(read("GhostChart.tsx")).not.toContain("EmptyArt");
  });

  it("uses no chart library and no vendor names in what a person reads", () => {
    for (const file of ["AnalyticsPages.tsx", "AnalyticsCharts.tsx", "analyticsKit.tsx", "GhostChart.tsx", "analyticsView.ts"]) {
      const text = read(file);
      expect(text, file).not.toMatch(/from "(recharts|chart\.js|d3|victory|nivo|@visx|echarts)/);
      expect(text, file).not.toMatch(/crust\s?data|apollo|openai|anthropic|supabase|railway|zoho|juicebox/i);
    }
  });

  it("has no icons on the pages, no tone classes and no cheerful copy", () => {
    const pages = read("AnalyticsPages.tsx");
    expect(pages).not.toMatch(/from "@phosphor-icons\/react"/);
    expect(read("AnalyticsCharts.tsx")).not.toMatch(/phosphor/);
    for (const file of ["AnalyticsPages.tsx", "analyticsView.ts", "analyticsKit.tsx"]) {
      expect(read(file), file).not.toMatch(/on a roll|along the way|all calm|nudges|Sparkle|!["`']/i);
    }
  });
});

describe("the page's frame and chrome", () => {
  const css = readFileSync(resolve(__dirname, "..", "analytics.css"), "utf8");
  const dashboard = css.slice(css.indexOf("the dashboard"));

  it("scrolls in the main column when the console locks its frame to a tall window, so a page is never cut off", () => {
    const block = dashboard.match(/@media \(min-height: 1001px\) \{[^}]*\.con-main:has\(> \.an-page\)[^}]*\}/);
    expect(block, "an Analytics page needs its own scroll in the main column above 1000px tall").not.toBeNull();
    expect(block![0]).toContain("overflow-y: auto");
  });

  it("is as tall as its content, never a fixed height, so a short page is short and a long one scrolls", () => {
    expect(dashboard).not.toMatch(/height:\s*calc\(100dvh/);
    expect(dashboard).not.toMatch(/grid-template-rows/);
  });

  it("keeps the chrome of every card the same: 24 px of padding, 24 px between, a hairline border, 16 px corners, no gradients", () => {
    expect(dashboard).toMatch(/--an-gap: 24px/);
    expect(dashboard).toMatch(/\.an-card \{[^}]*padding: 24px[^}]*border-radius: 16px/);
    expect(dashboard).toMatch(/\.an-kpis \{[^}]*padding: 24px[^}]*border-radius: 16px/);
    expect(dashboard).not.toMatch(/gradient\(/);
  });

  it("holds the type to a calm scale: a 24 px title, 14 px card titles, 28 px figures, 13 px for the rest", () => {
    expect(dashboard).toMatch(/\.con-h1 \{[^}]*font-size: 24px/);
    expect(dashboard).toMatch(/\.an-card-h h2 \{[^}]*font: 600 14px\/20px/);
    expect(dashboard).toMatch(/\.an-kpis dd:not\(\.an-muted\) \{[^}]*font: var\(--type-num-lg\)[^}]*tabular-nums/);
    // a card's text is the body-sm step; there is no other size in its table, chart or list
    expect(dashboard).not.toMatch(/\.an-(tbl|facts|look)[^{]*\{[^}]*font: var\(--type-(caption|body|label)\)/);
  });

  it("uses one accent: orange is the hired bar, and nothing else", () => {
    const uses = dashboard.match(/var\(--accent-(fill|text)\)/g) ?? [];
    // focus rings are the console's own; the mark is the one below
    const marks = dashboard.match(/(\.anc-hb-track i\.is-accent)[^{]*\{[^}]*var\(--accent-(fill|text)\)/g) ?? [];
    expect(marks.length).toBe(1);
    expect(uses.length).toBeGreaterThanOrEqual(1);
    expect(dashboard).not.toMatch(/--st-(outreach|replied|interviewing|passed)/);
  });

  it("keeps colour to tokens: no literal colour in the dashboard's styles", () => {
    expect(dashboard.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([]);
  });
});
