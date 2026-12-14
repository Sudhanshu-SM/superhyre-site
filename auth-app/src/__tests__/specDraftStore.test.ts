import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* The shared requirements store: a draft asked from any screen shows as drafting everywhere, the spec it returns is
   shown without waiting for a read, and a failure keeps its reason. */
const net = vi.hoisted(() => ({
  get: vi.fn(),
  draft: vi.fn(),
}));
vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  LIVE: true,
  api: () => Promise.resolve({ runs: [] }),
}));
vi.mock("../api/agent", async (orig) => {
  const real = await orig<typeof import("../api/agent")>();
  return { ...real, specApi: { ...real.specApi, get: net.get, draft: net.draft } };
});
vi.mock("../campaignStore", async (orig) => ({ ...(await orig<typeof import("../campaignStore")>()), refreshCampaign: () => undefined }));

import { draftSpec, reloadSpec, resetSpecDrafts, specState } from "../specDraft";

const row = { id: "s1", version: 1, spec: { title: "Writer" }, jdText: "jd", approvedAt: null, createdAt: "2026-12-14T10:00:00Z" };

beforeEach(() => { resetSpecDrafts(); net.get.mockReset(); net.draft.mockReset(); });
afterEach(() => resetSpecDrafts());

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("draftSpec", () => {
  it("drafting shows at once, and the drafted spec lands even when an older read answers after it", async () => {
    let resolveDraft!: (r: typeof row) => void;
    net.draft.mockReturnValue(new Promise((r) => { resolveDraft = r; }));
    let resolveRead!: (v: unknown) => void;
    // A read started before the draft lands, answering (with nothing) only after it.
    net.get.mockReturnValueOnce(new Promise((r) => { resolveRead = r; }));
    net.get.mockResolvedValue({ latest: row, approved: null });
    const reading = reloadSpec("c1");
    const done = draftSpec("c1");
    expect(specState("c1").drafting).toBe(true);
    resolveDraft(row);
    await done;
    resolveRead({ latest: null, approved: null });
    await reading;
    await tick();
    const st = specState("c1");
    expect(st.drafting).toBe(false);
    expect(st.latest?.id).toBe("s1");
    expect(st.failed).toBe(false);
  });

  it("a failed draft keeps its reason", async () => {
    net.get.mockResolvedValue({ latest: null, approved: null });
    net.draft.mockRejectedValue(new Error("The JD was too short to read."));
    await draftSpec("c2").catch(() => undefined);
    await tick();
    const st = specState("c2");
    expect(st.drafting).toBe(false);
    expect(st.failed).toBe(true);
    expect(st.draftError).toBeTruthy();
  });
});
