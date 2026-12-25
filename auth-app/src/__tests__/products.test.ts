import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ALL_OPEN, hiddenRoutes, loadProducts, missingLine, productOf, productOpen, productsNow, resetProducts, statusFrom,
} from "../products";
import type { Product, ProductStatus } from "../products";
import { buildEntries } from "../Palette";
import { noWorkspace, organisationToOpen } from "../App";
import { ONBOARDING_URL } from "../config";
import type { Me } from "../api/identity";

const SRC = resolve(__dirname, "..");

/** Sourcing and Outreach are products a workspace has or not; an account with no workspace goes to onboarding. */

describe("which pages are a product's", () => {
  it("are Sourcing, Outreach and a campaign's Outreach, and nothing else", () => {
    expect(productOf("campaign-sourcing")).toBe("sourcing");
    expect(productOf("calls")).toBe("outreach");
    expect(productOf("campaign-calls")).toBe("outreach");
    for (const r of ["home", "campaigns", "campaign-overview", "campaign-candidates", "settings", "analytics-overview"] as const) {
      expect(productOf(r)).toBeNull();
    }
  });
});

describe("what core.has_product answers", () => {
  it("is read strictly: anything but the four answers is not an answer", () => {
    for (const s of ["active", "suspended", "requested", "none"]) expect(statusFrom(s)).toBe(s);
    expect(statusFrom("ACTIVE")).toBe("unknown");
    expect(statusFrom(null)).toBe("unknown");
    expect(statusFrom({ status: "active" })).toBe("unknown");
  });

  it("opens a page only while the product is active, holds it while asking, and shows it when nothing could be asked", () => {
    expect(productOpen("active")).toBe(true);
    expect(productOpen("suspended")).toBe(false);
    expect(productOpen("requested")).toBe(false);
    expect(productOpen("none")).toBe(false);
    expect(productOpen("loading")).toBeNull();
    expect(productOpen("unknown")).toBe(true);
  });
});

describe("the sidebar and quick find", () => {
  it("leave out every page of a product that is not active", () => {
    const hidden = hiddenRoutes({ sourcing: "none", outreach: "active" });
    expect([...hidden]).toEqual(["campaign-sourcing"]);
    expect([...hiddenRoutes({ sourcing: "active", outreach: "suspended" })].sort()).toEqual(["calls", "campaign-calls"]);
    expect(hiddenRoutes(ALL_OPEN).size).toBe(0);
    expect(hiddenRoutes({ sourcing: "loading", outreach: "loading" }).size).toBe(3);
  });

  it("drops them from quick find too", () => {
    const ids = buildEntries("Role", "owner", hiddenRoutes({ sourcing: "none", outreach: "none" })).map((e) => e.id);
    expect(ids).not.toContain("campaign-sourcing");
    expect(ids).not.toContain("calls");
    expect(ids).not.toContain("campaign-calls");
    expect(ids).toContain("campaigns");
    const all = buildEntries("Role", "owner").map((e) => e.id);
    expect(all).toContain("calls");
    expect(all).toContain("campaign-sourcing");
  });
});

describe("a link to a product the workspace does not have", () => {
  it("says so in one plain line, for each reason", () => {
    expect(missingLine("sourcing", "none").title).toBe("This workspace doesn't have Sourcing");
    expect(missingLine("outreach", "suspended").title).toBe("Outreach is paused for this workspace");
    expect(missingLine("outreach", "requested").title).toBe("Outreach isn't on yet");
  });

  it("is drawn by the console before the page itself", () => {
    const console = readFileSync(resolve(SRC, "Console.tsx"), "utf8");
    const at = (s: string) => console.indexOf(s);
    expect(at("productShown === false")).toBeGreaterThan(0);
    expect(at("productShown === false")).toBeLessThan(at('route === "calls" ? ('));
    expect(at("productShown === false")).toBeLessThan(at('route === "campaign-sourcing" ? ('));
  });
});

describe("reading a workspace's products", () => {
  afterEach(() => resetProducts());
  const answers = (map: Record<Product, ProductStatus | "unknown">) => async (_org: string, p: Product) => map[p];

  it("asks for both products of the workspace", async () => {
    const asked: string[] = [];
    const got = await loadProducts("org-1", { ask: async (org, p) => { asked.push(`${org}:${p}`); return p === "sourcing" ? "active" : "none"; } });
    expect(asked.sort()).toEqual(["org-1:outreach", "org-1:sourcing"]);
    expect(got).toEqual({ sourcing: "active", outreach: "none" });
  });

  it("opens everything with no workspace to ask about", async () => {
    expect(await loadProducts(null)).toEqual(ALL_OPEN);
  });

  it("takes a failed question as not known, never as not having it", async () => {
    const got = await loadProducts("org-1", { ask: async () => { throw new Error("offline"); } });
    expect(got).toEqual({ sourcing: "unknown", outreach: "unknown" });
  });

  it("lets the newest workspace have the last word", async () => {
    let release: () => void = () => {};
    const slow = new Promise<void>((r) => { release = r; });
    const first = loadProducts("old", { ask: async () => { await slow; return "active"; } });
    await loadProducts("new", { ask: answers({ sourcing: "none", outreach: "none" }) });
    release();
    await first;
    expect(productsNow()).toEqual({ sourcing: "none", outreach: "none" });
  });

  it("asks core.has_product with the publishable client, by its own argument names", () => {
    const src = readFileSync(resolve(SRC, "products.ts"), "utf8");
    expect(src).toContain('supabase.schema("core").rpc("has_product", { p_org: org, p_product: product })');
  });
});

describe("an account with no workspace", () => {
  const me = (scope: Me["scope"]["kind"], workspaces: Me["workspaces"] = []): Me => ({
    user: { id: "u1", email: "a@acme.dev", fullName: null, avatarUrl: null, timeZone: "UTC", emailSignature: null },
    scope: { userId: "u1", kind: scope, organizationId: scope === "org" ? "o1" : null, schema: scope === "org" ? "tenant_acme" : "personal", role: scope === "org" ? "owner" : null },
    workspaces,
    onboarding: {
      email: "a@acme.dev", domain: "acme.dev", personalEmail: false, canCreateOrganisation: true, organisation: null,
      membership: "none", memberOf: null, staysPersonal: false,
    },
  });

  it("is one the database scopes as personal", () => {
    expect(noWorkspace(me("personal"))).toBe(true);
    expect(noWorkspace(me("org"))).toBe(false);
  });

  it("is taken into the organisation it is in, when it has one", () => {
    const org = { kind: "org" as const, organizationId: "o1", name: "Acme", logoUrl: null, role: "recruiter" as const, active: false };
    expect(organisationToOpen(me("personal", [org]))).toBe("o1");
    expect(organisationToOpen(me("personal"))).toBeNull();
  });

  it("goes to the Interview Agent's onboarding, as a full page load", () => {
    expect(ONBOARDING_URL).toBe("https://app.superhyre.com/onboarding");
    const app = readFileSync(resolve(SRC, "App.tsx"), "utf8");
    expect(app).toContain("window.location.replace(ONBOARDING_URL)");
    expect(app).not.toMatch(/LeanSetup|setup\/lean/);
  });
});
