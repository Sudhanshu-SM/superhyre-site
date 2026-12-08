import { api } from "./client";

/**
 * A campaign's company walk (server: modules/market): which companies automated search goes through, how far it has got, and how many
 * people it found at each. Reading it never spends anything; the company list is bought only once the search is started.
 */
export type FrontierState = "needs_sector" | "mapping" | "walking" | "ran_out" | "failed";

export type FrontierCompany = {
  name: string;
  status: "queued" | "searching" | "done" | "skipped";
  peopleFound: number;
  band: string | null;
  city: string | null;
  isNew?: boolean;
  /** 0 = a competitor; 1, 2 = where people there worked before; sector companies are ring 0 of another source. */
  ring?: number;
  source?: string;
};

export type TreePart = { companies: number; searched: number; people: number };
export type TreeGroups = { competitor: TreePart; tree: TreePart; sector: TreePart };
export type TreeGroup = keyof TreeGroups;
/** The talent tree: competitors and where the people found work, then where those people worked before, five levels deep. */
export type SearchTree = {
  competitors: string[];
  /** Five levels (owner, 8 Dec), the roots included. */
  depth: number;
  suggested: boolean;
  /** Whose competitors they are: the campaign's client. */
  of: string | null;
  groups: TreeGroups;
};

export type FrontierView = {
  state: FrontierState;
  enabled: boolean;
  where: { industries: string[]; countries: string[]; sizes: string[]; cities: string[]; named: string[] };
  map: { state: "new" | "mapping" | "ready" | "failed"; companies: number; newThisWeek: number; updatedAt: string | null } | null;
  counts: { companies: number; searched: number; left: number; people: number };
  companies: FrontierCompany[];
  /** Companies we already hold that fit, shown before the full list is made. */
  known: { total: number; companies: Array<Pick<FrontierCompany, "name" | "band" | "city">> } | null;
  newPeople: number;
  perBatch: number;
  tree?: SearchTree;
};

export const frontierApi = {
  read: (campaignId: string) => api<FrontierView>("GET", `/v1/campaigns/${campaignId}/frontier`),
  companies: (campaignId: string, q = "", offset = 0, group?: TreeGroup) =>
    api<{ total: number; companies: Array<Omit<FrontierCompany, "isNew"> & { domain: string | null }> }>(
      "GET",
      `/v1/campaigns/${campaignId}/frontier/companies?${new URLSearchParams({ ...(q ? { q } : {}), offset: String(offset), ...(group ? { group } : {}) })}`,
    ),
  /** Suggests the client's competitors the first time (a short AI read, no credits). */
  tree: (campaignId: string) => api<SearchTree>("GET", `/v1/campaigns/${campaignId}/frontier/tree`),
  saveTree: (campaignId: string, tree: Pick<SearchTree, "competitors" | "depth">) =>
    api<SearchTree>("PUT", `/v1/campaigns/${campaignId}/frontier/tree`, tree),
  refresh: (campaignId: string) => api<{ queued: boolean }>("POST", `/v1/campaigns/${campaignId}/frontier/refresh`, {}),
  unviewed: (campaignId: string, people: string[]) =>
    api<{ unviewed: number }>("POST", `/v1/campaigns/${campaignId}/matches/unviewed`, { people }),
  viewed: (campaignId: string, people: string[] | "all") =>
    api<{ viewed: number }>("POST", `/v1/campaigns/${campaignId}/matches/viewed`, people === "all" ? { all: true } : { people }),
};
