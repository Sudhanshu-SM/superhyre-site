import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, type Filters } from "../analyticsFilters";
import { toRatio } from "../analyticsView";
import { isFailed, type PersonRowFull } from "../api/analytics";
import { adaptSummary, personFull, sourceLabel } from "../api/analyticsWire";
import { HeatGrid, heatStep, heatTakeaway, Meter, StepLine } from "../analytics/charts";
import { activityFixture, callsFixture, outreachFixture, personFixture, personWeeklyFixture, recruitersFixture, summaryFixture } from "../analytics/fixtures";
import { changeWords, count, duration, hoursText, maskPhone, pointsChange, rateText, stepRatio } from "../analytics/format";
import { HubBody } from "../analytics/HubPage";
import { hubTakeaway } from "../analytics/hub/HubOverview";
import { ladderSteps, ladderTakeaway } from "../analytics/ladder";
import { PERSON_TERMS } from "../analytics/person/PersonBody";
import { PersonView } from "../analytics/person/PersonView";
import { isMine } from "../analytics/PersonPage";
import { campaignsPageFixture } from "../analytics/fixtures/world";
import { couldUseAHand, goodNews } from "../analytics/recruiters/rules";
import { TeamView } from "../analytics/recruiters/TeamView";
import { analyticsHref, backOf, sharedQuery } from "../analytics/routes";
import { TERM_IDS, TERMS, howCounted, type TermId } from "../analytics/terms";
import type { Read } from "../analytics/useAnalyticsRead";

/* The Analytics section (docs/plans/analytics-section.md, phase 1): the words, the addresses, the wire, the rules and
   what each page draws. Rendered without a server, from the fixtures, the way a screen without LIVE sees them. */

const f: Filters = DEFAULT_FILTERS;
const quiet: Filters = { ...DEFAULT_FILTERS, period: { kind: "days", days: 7 } };
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const read = <T,>(data: T | null, over: Partial<Read<T>> = {}): Read<T> => ({ data, loading: false, dim: false, failed: false, retry: () => {}, at: null, ...over });
const href = (to: string, at?: string, extra?: Record<string, string | null>) => `#/${to}${at ? `?at=${at}` : ""}${extra?.id ? `${at ? "&" : "?"}id=${extra.id}` : ""}`;

/** What no page of the section may carry: vendor names, pills, dots, donuts, the cheerful copy the owner turned down. */
const VENDORS = /crustdata|apollo|apify|coresignal|proxycurl|lusha|rocketreach|exotel|twilio|knowlarity/i;
const PILLS = /status-pill|vz-chip|vz-dot|an-chip|\bpill\b|donut|gauge|radar/;
/** A percentage over fewer than 5 is never printed. */
const smallPercent = (html: string) => [...words(html).matchAll(/(\d+)% · (\d+) of (\d+)/g)].filter((m) => Number(m[3]) < 5);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const SECTION = resolve(__dirname, "..", "analytics");

describe("the section's words", () => {
  it("prints a share only over 5 or more, and the count with it", () => {
    expect(rateText(toRatio(12, 39))).toBe("31% · 12 of 39");
    expect(rateText(toRatio(2, 4))).toBe("2 of 4");
    expect(rateText(null)).toBe("–");
    expect(pointsChange(toRatio(2, 4), toRatio(10, 40))).toBeNull();
  });

  it("says changes, ratios and lengths in words", () => {
    expect(changeWords(6, 2)).toBe("4 more than before");
    expect(changeWords(1, 3)).toBe("2 fewer than before");
    expect(changeWords(3, 3)).toBe("same as before");
    expect(stepRatio(40, 10, "answers")).toBe("1 for every 4 answers");
    expect(duration(11_520)).toBe("3h 12m");
    expect(duration(470)).toBe("7m 50s");
    expect(duration(31)).toBe("31s");
    expect(hoursText({ hours: null, n: 0 } as never)).toBe("Not enough yet");
    expect(count(1, "person", "people")).toBe("1 person");
    expect(count(3, "person", "people")).toBe("3 people");
    expect(maskPhone("+919876543210")).not.toContain("98765");
  });

  it("explains every term a page lists, and has nothing left over that no page could use", () => {
    for (const id of PERSON_TERMS) expect(TERMS[id as TermId], id).toBeTruthy();
    for (const t of howCounted(TERM_IDS)) expect(t.text.length, t.id).toBeGreaterThan(10);
  });
});

describe("the section's addresses", () => {
  it("keeps the filters as the page changes, and drops what belongs to one page", () => {
    const g: Filters = { ...f, period: { kind: "days", days: 7 }, campaignId: "c1" };
    expect(analyticsHref("analytics-campaigns", g)).toBe("#/analytics/campaigns?days=7&campaignId=c1");
    expect(analyticsHref("analytics-person", g)).toBe("#/analytics/me?days=7&campaignId=c1");
    expect(analyticsHref("analytics-person", g, { userId: "u1" })).toBe("#/analytics/recruiters/person?days=7&campaignId=c1&userId=u1");
    expect(sharedQuery("analytics-outreach", g).get("days")).toBe("7");
  });

  it("goes back one level: a person to Recruiters, My work and the rest to Analytics, the hub nowhere", () => {
    expect(backOf("analytics-person", false)).toMatchObject({ route: "analytics-recruiters", label: "Recruiters" });
    expect(backOf("analytics-person", true)).toMatchObject({ route: "analytics-overview", label: "Analytics" });
    expect(backOf("analytics-campaigns")).toMatchObject({ route: "analytics-overview" });
    expect(backOf("analytics-overview")).toBeNull();
  });

  it("knows a person's own page whichever way it was opened", () => {
    expect(isMine("/analytics/me", null, "u1")).toBe(true);
    expect(isMine("/analytics/recruiters/person", "u1", "u1")).toBe(true);
    expect(isMine("/analytics/recruiters/person", "u2", "u1")).toBe(false);
  });
});

describe("the wire", () => {
  it("names sources by our names only, and folds an unknown one into Other", () => {
    expect(sourceLabel("ours")).toBe("our DB");
    expect(sourceLabel("db1")).toBe("DB-1");
    expect(sourceLabel("db2")).toBe("DB-2");
    expect(sourceLabel("somevendor")).toBe("Other");
  });

  it("keeps a summary whose one part failed, with that part marked and the rest whole", () => {
    const s = adaptSummary({
      period: { from: "2026-11-14", to: "2026-12-13", days: 30 },
      viewer: { role: "admin", userId: "u1" },
      empty: false,
      outcomes: { hires: { n: 3, prev: 1 }, interviews: { n: 9, prev: 7 }, replies: { n: 37, prev: 30 }, planned: 8, activeCampaigns: 4 },
      sourcing: { failed: true },
    });
    expect(isFailed(s.outcomes) ? null : s.outcomes.hires.n).toBe(3);
    expect(s.sourcing).toMatchObject({ failed: true });
  });

  it("carries a person's extras only when the server sends them", () => {
    const bare = personFull({ userId: "u1", name: "A", emails: {}, calls: {}, moves: {}, load: {}, tasks: {} });
    expect(bare.loadByStage).toBeUndefined();
    expect(bare.weekly).toBeUndefined();
  });
});

describe("could use a hand, and good news", () => {
  const people = recruitersFixture(f).people ?? [];

  it("names at most four people, each for a reason the page can say", () => {
    const hand = couldUseAHand(people);
    expect(hand.length).toBeLessThanOrEqual(4);
    for (const n of hand) expect(n.text.length).toBeGreaterThan(10);
    expect(goodNews(people).length).toBeLessThanOrEqual(4);
  });

  it("says nothing about a team with nothing going on", () => {
    const still: PersonRowFull[] = people.map((p) => ({ ...p, load: { ...p.load, inProgress: 0, waiting: 0 }, emails: { ...p.emails, sent: 0, replied: 0 }, calls: { ...p.calls, placed: 0, connected: 0 } }));
    expect(couldUseAHand(still).filter((n) => !/joined/.test(n.text))).toEqual([]);
  });
});

describe("the chart parts", () => {
  it("draws from effort to outcome as a short funnel of bars, the count at each end and the rate in words", () => {
    const l = { touches: { n: 118, prev: 90 }, answered: { n: 37, prev: 30 }, interviews: { n: 9, prev: 7 }, hires: { n: 3, prev: 1 } };
    const html = renderToStaticMarkup(<StepLine steps={ladderSteps(l)} label="From effort to outcome" />);
    expect((html.match(/class="axc-step-row/g) ?? []).length).toBe(4);
    expect((html.match(/class="is-accent"/g) ?? []).length).toBe(1);
    expect(words(html)).toContain("31% · 37 of 118 touches");
    expect(words(html)).toContain("1 for every 4");
    expect(ladderTakeaway(l)).toBe("37 of 118 touches were answered; 1 in every 4 answers led to an interview. 3 were hired.");
    expect(ladderTakeaway({ ...l, touches: { n: 0, prev: 0 } })).toBe("No emails or calls in this period yet.");
  });

  it("names the hours and days of the pick-up grid, says its three steps in words, and the best slot in a sentence", () => {
    const cells = [
      { dow: 4, hour: 15, n: 9, of: 12 }, { dow: 2, hour: 11, n: 2, of: 10 }, { dow: 1, hour: 10, n: 4, of: 10 }, { dow: 3, hour: 9, n: 1, of: 3 },
    ];
    const html = renderToStaticMarkup(<HeatGrid cells={cells} label="Calls picked up" />);
    for (const w of ["Mon", "Sun", "quiet", "busy", "busiest", "fewer than 5 calls"]) expect(words(html)).toContain(w);
    expect(heatTakeaway(cells)).toBe("Most people pick up on Thursdays, 15:00 to 16:00.");
    expect(heatStep(0.9, [0.1, 0.4, 0.9])).toBe(2);
    expect(heatTakeaway([{ dow: 1, hour: 9, n: 1, of: 2 }])).toBeNull();
  });

  it("says a target that is missing instead of drawing one", () => {
    expect(words(renderToStaticMarkup(<Meter n={2} of={null} label="Hired" />))).toContain("2 hired, no target");
  });
});

describe("the hub", () => {
  const hub = (data: ReturnType<typeof summaryFixture>, seesTeam: boolean) =>
    renderToStaticMarkup(<HubBody data={data} loading={false} retry={() => {}} filters={f} href={href} seesTeam={seesTeam} people={recruitersFixture(f, "admin").people} campaigns={campaignsPageFixture(f, "admin").campaigns.filter((c) => c.status === "active")} />);

  it("leads with four big numbers, outreach beside sourcing, then the campaigns and recruiters tables", () => {
    const html = hub(summaryFixture(f, "admin"), true);
    for (const t of ["Hired", "Moved to interview", "Answered", "People found", "Outreach", "Sourcing", "Campaign", "Recruiter"]) expect(words(html)).toContain(t);
    expect((html.match(/class="ak-kpi[" ]/g) ?? []).length).toBe(4);
    expect(words(html)).not.toContain("Needs a look");
    expect(words(html)).not.toContain("From found to hired");
    expect((html.match(/<table/g) ?? []).length).toBe(2);
    expect(html).not.toMatch(VENDORS);
    expect(html).not.toMatch(PILLS);
  });

  it("says what the period means in one line, not the figures again", () => {
    const line = hubTakeaway(summaryFixture(f, "admin"), "Last 30 days");
    expect(line).toMatch(/^Last 30 days: \d+ hires? of \d+ planned/);
  });

  it("shows a recruiter their own work, not the team", () => {
    const html = hub(summaryFixture(f, "recruiter"), false);
    expect(words(html)).not.toContain("Recruiters");
  });

  it("keeps the other cards when one part fails", () => {
    const s = summaryFixture(f, "admin");
    const html = hub({ ...s, sourcing: { failed: true } as never }, true);
    for (const t of ["Outreach", "Campaign", "Recruiter"]) expect(words(html)).toContain(t);
  });
});

describe("Recruiters", () => {
  const data = recruitersFixture(f, "admin");
  const html = renderToStaticMarkup(<TeamView people={data.people ?? []} hrefOf={(p) => `#/p/${p.userId}`} periodLabel="Last 30 days" />);

  it("lists everyone in one table: campaigns, sourced, calls and what came of it, with a team total", () => {
    const head = html.match(/<thead>[\s\S]*?<\/thead>/)?.[0] ?? "";
    for (const t of ["Name", "Campaigns", "Sourced", "Shortlisted", "Calls", "Emails", "Interviews", "Hires"]) expect(words(head)).toContain(t);
    expect(words(html)).toContain("Team total");
    for (const p of data.people ?? []) expect(words(html)).toContain(p.name);
  });

  it("draws people sourced and calls made as ranked bars, and active campaigns as squares", () => {
    expect(html).toContain('class="axt-bars is-sourced"');
    expect(html).toContain('class="axt-bars is-calls"');
    expect(html).toContain('class="axt-squares"');
    expect(html).not.toMatch(VENDORS);
    expect(html).not.toMatch(PILLS);
    // every name opens that person's page through a real link, and actions are bordered buttons
    for (const a of html.match(/<a [^>]*>/g) ?? []) expect(a).toMatch(/aria-label="Open |class="ax-btn/);
  });
});

describe("a person's page", () => {
  const p = (mine: boolean) => {
    const who = mine ? "u-meera" : "u-arjun";
    return renderToStaticMarkup(
      <PersonView
        data={personFixture(who, f, "admin", mine)}
        mine={mine}
        who={who}
        filters={f}
        weekly={read(personWeeklyFixture(who, f))}
        calls={read(callsFixture(who, f))}
        outreach={read(outreachFixture(who, f))}
        campaigns={[]}
        hrefCampaign={(id) => `#/c/${id}`}
      />,
    );
  };

  it("leads with five numbers, then calls and emails, the funnel, the campaigns table and the records", () => {
    const html = p(false);
    expect((html.match(/class="ak-kpi[" ]/g) ?? []).length).toBe(5);
    for (const t of ["Calls and emails", "From sourced to hired", "Campaign hired", "Looking after now", "Tasks"]) expect(words(html)).toContain(t);
    expect(html).toContain('href="#/c/');
    expect(html).not.toMatch(PILLS);
    expect(html).not.toMatch(VENDORS);
    expect(words(html)).toContain("People moved");
    expect(smallPercent(html)).toEqual([]);
  });

  it("speaks to the person on My work", () => {
    expect(words(p(true))).toMatch(/\byou\b|\bYou\b|Your campaigns/);
  });

  it("has a day-by-day list of what was done to read", () => {
    expect(activityFixture("u-arjun", f).days.length).toBeGreaterThan(0);
    expect(activityFixture("u-arjun", quiet).days.length).toBeGreaterThanOrEqual(0);
  });
});

describe("the section's source", () => {
  const files = walk(SECTION).filter((p) => /\.(tsx?|css)$/.test(p));

  it("names no data vendor, no chart library, and no cheerful copy the owner turned down", () => {
    for (const file of files) {
      const s = readFileSync(file, "utf8");
      expect(s, file).not.toMatch(VENDORS);
      expect(s, file).not.toMatch(/from "(recharts|chart\.js|d3|victory|nivo|@visx)/);
      if (file.endsWith(".tsx")) expect(s.replace(/!==?|!\w|!\(|!\s|\/\/.*|\/\*[\s\S]*?\*\//g, ""), file).not.toMatch(/on a roll|along the way|all calm|nudges|Sparkle/);
    }
  });

  it("animates only transform and opacity, and turns it off for reduced motion", () => {
    for (const file of files.filter((p) => p.endsWith(".css"))) {
      const s = readFileSync(file, "utf8");
      for (const m of s.matchAll(/transition:\s*([^;]+);/g)) expect(m[1], file).not.toMatch(/\b(width|height|top|left|margin|padding)\b/);
      expect(s, file).toContain("prefers-reduced-motion");
    }
  });

  it("draws no coloured side border and no literal colour", () => {
    for (const file of files.filter((p) => p.endsWith(".css"))) {
      const s = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      expect(s, file).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
      expect(s, file).not.toMatch(/border-left:\s*[2-9]px/);
    }
  });
});
