import { useEffect, useMemo, useRef, useState } from "react";
import { filtersApi } from "./api/agent";
import { api } from "./api/client";
import { refreshCampaign, useCampaignRow } from "./campaignStore";
import type { Values } from "./filters";
import { diffFilters, valuesFromSetup, valuesFromSpec, withSaved } from "./liveFilters";
import { sourceModeOf, type SourceMode } from "./sources";
import { useCampaignSpec } from "./specDraft";

export type CampaignFilters = {
  /** What the stored job description fills (in the words the campaign's source holds), under what was set by hand. */
  base: Values;
  /** The base with what a person or the agent set over it: what the next search uses. */
  applied: Values;
  /** Each person's unsaved edits (`setup.filtersDraft`). */
  drafts: unknown;
  /** Where the campaign's searches look. */
  mode: SourceMode;
  /** The campaign, its requirements or the JD's filters are still being read. */
  loading: boolean;
  /** Saves `values` as the campaign's filters: only what differs from the base is kept, so the JD can still change under the rest. */
  save: (values: Values) => Promise<void>;
};

/**
 * A campaign's search filters, as the filter panel shows them, wherever it is shown (the agent's chat, the Sourced page).
 *
 * The base is every field the stored JD can fill (GET …/filters/from-jd). Until it arrives, and if it can't be read, the requirements'
 * own fields; with no requirements, the campaign's set-up. What a person or the agent set (`setup.filters`) stays over it.
 * `campaignId` empty: nothing is read and the panel has nothing to show.
 */
export function useCampaignFilters(campaignId: string): CampaignFilters {
  const spec = useCampaignSpec(campaignId);
  const row = useCampaignRow(campaignId);
  const mode = sourceModeOf(row?.setup);
  const specNow = spec.approved ?? spec.latest;

  const jdKey = campaignId ? `${campaignId}|${specNow?.id ?? "-"}|${specNow?.approvedAt ?? "-"}|${mode}` : "";
  const [jdBase, setJdBase] = useState<{ key: string; values: Values } | null>(null);
  const [jdFailed, setJdFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!jdKey || !specNow) return undefined;
    let gone = false;
    api<{ values?: Values }>("GET", `/v1/campaigns/${campaignId}/filters/from-jd`).then(
      (r) => { if (!gone) setJdBase({ key: jdKey, values: r.values ?? {} }); },
      () => { if (!gone) setJdFailed(jdKey); },
    );
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jdKey]);
  const jdReady = !specNow || jdBase?.key === jdKey || jdFailed === jdKey;

  const base = useMemo<Values>(
    () => (specNow ? (jdBase?.key === jdKey ? jdBase.values : valuesFromSpec(specNow.spec)) : valuesFromSetup(row?.setup)),
    [specNow, row?.setup, jdBase, jdKey],
  );
  const applied = useMemo<Values>(
    () => withSaved(base, row?.setup?.filters as Values | undefined),
    [base, row?.setup?.filters],
  );

  /* The campaigns list carries no set-up (only one campaign read does): the campaign is read once, so its saved filters and drafts
     are there after a reload rather than only after something else happened to read it again. A campaign with no set-up at all
     stays without one: the panel stops waiting for it after a moment. */
  const asked = useRef<string | null>(null);
  const hasSetup = !!row?.setup;
  const [waited, setWaited] = useState<string | null>(null);
  useEffect(() => {
    if (!campaignId || hasSetup || asked.current === campaignId) return undefined;
    asked.current = campaignId;
    refreshCampaign(campaignId);
    const t = window.setTimeout(() => setWaited(campaignId), 3000);
    return () => window.clearTimeout(t);
  }, [campaignId, hasSetup]);
  const setupPending = !hasSetup && waited !== campaignId;

  const save = useMemo(
    () => async (values: Values) => {
      await filtersApi.save(campaignId, diffFilters(base, values));
      refreshCampaign(campaignId);
    },
    [campaignId, base],
  );

  return {
    base,
    applied,
    drafts: (row?.setup as Record<string, unknown> | undefined)?.filtersDraft,
    mode,
    loading: !row || setupPending || !spec.ready || !jdReady,
    save,
  };
}
