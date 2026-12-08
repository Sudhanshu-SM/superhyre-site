import { api } from "./client";

/**
 * Automated search for one campaign (server: sourcing/auto-search.ts). The campaign's daily-search watch with its own settings; the status
 * also comes with every campaign row (`ApiCampaign.autoSearch`), so the mark needs no call of its own.
 */
export type AutoSearchState = "searching" | "on" | "resting" | "exhausted" | "paused" | "off";

export type AutoSearchStatus = {
  state: AutoSearchState;
  newToday: number;
  nextAt: string | null;
  reason: string | null;
  agentId: string | null;
};

export type AutoSearchSettings = {
  pace: "morning" | "day";
  keepReady: number;
  dayMax: number;
  days: "daily" | "weekdays";
  from: string;
  to: string;
  notify: "twice" | "each" | "off";
};

export type AutoSearchView = {
  campaignId: string;
  saved: boolean;
  settings: AutoSearchSettings;
  status: AutoSearchStatus;
  holder: "me" | "teammate" | null;
  holderName: string | null;
  creditsPerWeek: number;
};

/** The ranges the server holds the numbers to (shared/auto-search.ts). */
export const AUTO_LIMITS = { keepReady: [3, 100], dayMax: [1, 30] } as const;

const path = (id: string) => `/v1/campaigns/${id}/auto-search`;
export const readAutoSearch = (campaignId: string) => api<AutoSearchView>("GET", path(campaignId));
export const saveAutoSearch = (campaignId: string, body: Partial<AutoSearchSettings> & { on?: boolean }) =>
  api<AutoSearchView>("PUT", path(campaignId), body);
export const actOnAutoSearch = (campaignId: string, action: "pause" | "resume" | "run_now") =>
  api<AutoSearchView>("PATCH", path(campaignId), { action });
