import { useCallback } from "react";
import type { CampaignFilters } from "../../campaignFilters";
import type { Values } from "../../filters";
import { FiltersPanel } from "../../FiltersPanel";

/**
 * The left column: the campaign's search filters, the same panel (and the same saved filters) the campaign's chat has,
 * so a filter changed in either place is changed in both. "Search again" there saves them and searches from here.
 * Always open here: no fold arrow (owner, 11 Dec 2026).
 */
export function FilterRail({ filters, campaignId, campaignName, meId, mayChange, onSearch, focus }: {
  /** The campaign's filters (useCampaignFilters), read once by the page: the cards mark what they ask for. */
  filters: CampaignFilters;
  campaignId: string;
  campaignName: string;
  meId: string;
  mayChange: boolean;
  /** Searches with the saved filters (after they are saved). */
  onSearch: () => Promise<void>;
  /** Opens at this group; `n` changes each time it is asked. */
  focus: { group: string; n: number } | null;
}) {
  const search = useCallback(
    async (values: Values) => {
      await filters.save(values);
      await onSearch();
    },
    [filters.save, onSearch],
  );

  return (
    <FiltersPanel
      campaignId={campaignId}
      campaignName={campaignName}
      base={filters.base}
      applied={filters.applied}
      drafts={filters.drafts}
      meId={meId}
      mode={filters.mode}
      mayChange={mayChange}
      loading={filters.loading}
      folded={false}
      onSearch={search}
      focus={focus}
    />
  );
}
