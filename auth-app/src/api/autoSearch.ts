import type { SourceProblem } from "../SourceProblemDialog";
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
  /** The last batch could not get people from its source, and why: shown once in a pop-up. Absent from older servers. */
  problem?: { why: SourceProblem; at: string } | null;
};

export type AutoSearchSettings = {
  pace: "morning" | "day";
  keepReady: number;
  dayMax: number;
  days: "daily" | "weekdays";
  from: string;
  to: string;
  notify: "each" | "off";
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
export const AUTO_LIMITS = { keepReady: [3, 100], dayMax: [1, 200] } as const;
/** "No limit" a day: the server's top of the range (shared AUTO_SEARCH.noDayMax). Only the monthly ceiling holds it then. */
export const NO_DAY_MAX = 1000;
/** The most automated search buys in a month, whatever the daily setting (shared DAILY_SEARCH.monthlyProfiles). */
export const MONTHLY_PROFILES = 3000;

const path = (id: string) => `/v1/campaigns/${id}/auto-search`;
export const readAutoSearch = (campaignId: string) => api<AutoSearchView>("GET", path(campaignId));
export const saveAutoSearch = (campaignId: string, body: Partial<AutoSearchSettings> & { on?: boolean }) =>
  api<AutoSearchView>("PUT", path(campaignId), body);
export const actOnAutoSearch = (campaignId: string, action: "pause" | "resume" | "run_now") =>
  api<AutoSearchView>("PATCH", path(campaignId), { action });
