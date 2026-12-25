import { describe, expect, it, vi } from "vitest";
import { movedTo } from "../consoleMap";

const APP = "https://app.superhyre.com";
const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }));

describe("movedTo", () => {
  it("goes to the app address the app gives for a moved page", async () => {
    const f = answer({ moved: ["campaigns"], to: `${APP}/campaigns/c1/pipeline` });
    expect(await movedTo("#/campaign/pipeline?campaign=c1", f, APP)).toBe(`${APP}/campaigns/c1/pipeline`);
    expect(f).toHaveBeenCalledWith(
      `${APP}/console-map?hash=${encodeURIComponent("#/campaign/pipeline?campaign=c1")}`,
      expect.anything(),
    );
  });

  it("opens here when the page has not moved", async () => {
    expect(await movedTo("#/analytics", answer({ moved: [], to: null }), APP)).toBeNull();
  });

  it("never asks for the review page or an invite", async () => {
    const f = answer({ to: `${APP}/x` });
    expect(await movedTo("#/review/tok", f, APP)).toBeNull();
    expect(await movedTo("#/invite/tok", f, APP)).toBeNull();
    expect(await movedTo("", f, APP)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("sends a candidate form to the interview site once it moved, and nothing else there", async () => {
    const IV = "https://interview.superhyre.com";
    expect(await movedTo("#/apply/key-1", answer({ to: `${IV}/apply/key-1` }), APP, IV)).toBe(`${IV}/apply/key-1`);
    expect(await movedTo("#/apply/key-1", answer({ to: null }), APP, IV)).toBeNull();
    expect(await movedTo("#/campaigns", answer({ to: `${IV}/acme` }), APP, IV)).toBeNull();
  });

  it("opens here when the app is down, slow to parse or answers with another site", async () => {
    expect(await movedTo("#/campaigns", answer({}, false), APP)).toBeNull();
    expect(await movedTo("#/campaigns", vi.fn(async () => Promise.reject(new Error("offline"))), APP)).toBeNull();
    expect(await movedTo("#/campaigns", answer({ to: "https://evil.example/campaigns" }), APP)).toBeNull();
  });
});
