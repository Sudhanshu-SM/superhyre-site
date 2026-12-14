import { describe, expect, it } from "vitest";
import type { CampaignRow } from "../campaignsData";
import { campaignByline, matchCampaigns } from "../sourcingSection/components/controls/CampaignPicker";
import { clampCount } from "../sourcingSection/components/SearchStrip";
import { DEFAULT_SEARCH_SIZE, SEARCH_MAX, SEARCH_MIN } from "../sourcingSection/model/words";

const row = (id: string, name: string, client: string | undefined, owner: string) =>
  ({ id, name, client, owner, location: "Pune" }) as unknown as CampaignRow;

describe("the campaign picker", () => {
  const rows = [
    row("a", "Backend Engineer", "Razorpay", "Asha Rao"),
    row("b", "Backend Engineer", "Zomato", "Vikram Shah"),
    row("c", "Product Designer", undefined, "Asha Rao"),
  ];

  it("tells two campaigns of the same name apart by company and owner", () => {
    expect(campaignByline(rows[0]!)).toBe("Razorpay · by Asha Rao");
    expect(campaignByline(rows[2]!)).toBe("by Asha Rao");
  });

  it("finds by name, company or owner, every word typed", () => {
    expect(matchCampaigns(rows, "").map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(matchCampaigns(rows, "backend zomato").map((r) => r.id)).toEqual(["b"]);
    expect(matchCampaigns(rows, "asha").map((r) => r.id)).toEqual(["a", "c"]);
    expect(matchCampaigns(rows, "nobody")).toEqual([]);
  });
});

describe("how many profiles a search brings", () => {
  it("is 20 unless changed, and held to what one search may ask for", () => {
    expect(DEFAULT_SEARCH_SIZE).toBe(20);
    expect(clampCount(0)).toBe(SEARCH_MIN);
    expect(clampCount(500)).toBe(SEARCH_MAX);
    expect(clampCount(12.6)).toBe(13);
    expect(clampCount(Number(""))).toBe(SEARCH_MIN);
    expect(clampCount(Number.NaN)).toBe(SEARCH_MIN);
  });
});
