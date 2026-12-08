import { useEffect, useMemo, useState } from "react";
import { dailySearchApi, type DailyRead } from "./api/dailySearch";
import type { RailChat } from "./chatGroups";
import { AUTO_LIMITS, type AutoSearchSettings, type AutoSearchStatus, type AutoSearchView, actOnAutoSearch, readAutoSearch, saveAutoSearch } from "./api/autoSearch";
import { type FrontierView, frontierApi } from "./api/frontier";
import { openAutoSearch } from "./autoSearchOpen";
import { whenWords } from "./autoSearchWords";
import { Stepper, Switch } from "./autoControls";
import { InfoTip } from "./components/InfoTip";
import { CountUp, SearchScene, type SceneState } from "./AutoSearchScene";
import { ArrowRight, GearSix, LockSimple, Pause, Play } from "@phosphor-icons/react";
import { refreshCampaign, useCampaignRow } from "./campaignStore";
import { DailySearchDialog } from "./DailySearchDialog";
import { dailyChatOf, dailyLine } from "./railDailyView";

/**
 * "Daily sourcing", the first of the rows under the figures at the top of the chat list: whether the daily search is on, and how many people
 * it found today, for the campaign the page is on or for all of them. Pressing it goes to where the people are: the campaign's own daily search chat
 * (the agent writes each morning's finds there), or, for all campaigns, the daily search itself. It is not drawn while the server has the
 * daily search switched off, or before it has answered.
 */

type Props = {
  /** The campaign the page is on, or null for all of them. */
  campaign: { id: string; name: string } | null;
  chats: readonly RailChat[] | undefined;
  /** Goes up when something the page did could have moved the numbers (a search ran, people were added): they are read again. */
  refresh: number;
  onOpenChat: (chat: RailChat) => void;
};

/** The row's words for one campaign's automated search: what it is doing, never a badge (A1 of the frontier plan). */
export function railWords(s: AutoSearchStatus | null | undefined): string {
  if (!s || s.state === "off") return "Set up";
  if (s.state === "paused") return "Paused";
  if (s.state === "exhausted") return "Searched everywhere";
  if (s.state === "searching") return s.newToday ? `Searching · ${s.newToday} found today` : "Searching…";
  return s.newToday ? `${s.newToday} found today` : "On";
}

/** "Up to 10 new people a day, through the day, Monday to Friday": what turning it on will do, in one line. */
export function planWords(s: AutoSearchSettings): string {
  return `Up to ${s.dayMax} new ${s.dayMax === 1 ? "person" : "people"} a day, ${s.pace === "day" ? "through the day" : "each morning"}, ${s.days === "weekdays" ? "Monday to Friday" : "every day"}.`;
}

/** How far the company walk has got, in one line; null when there is nothing to say (no list, or the walk is off). */
export function walkWords(walk: FrontierView | null): string | null {
  if (!walk || walk.enabled === false) return null;
  // A tree of companies (owner, 8 Dec): competitors and where the people found work, then where they worked before, five levels.
  if (walk.state === "mapping") return "Finding companies to start from…";
  if (walk.state === "ran_out") return `Searched all ${walk.counts.companies.toLocaleString()} companies`;
  if (walk.state === "walking" && walk.counts.companies > 0)
    return `Searched ${walk.counts.searched.toLocaleString()} of ${walk.counts.companies.toLocaleString()} companies`;
  return null;
}

/**
 * For one campaign, the top of the chat list is its automated search: off, one sentence on what it will do and a "Turn on" that starts it
 * with the saved (or default) settings; on, how many it found today, what it is doing, and three things to do (see them, pause, settings).
 * Anything more is in the panel (AutoSearchPanel.tsx), opened by "Settings".
 */
function CampaignRow({ campaign, refresh }: { campaign: { id: string; name: string }; refresh: number }) {
  const row = useCampaignRow(campaign.id);
  const status = row?.autoSearch ?? null;
  const [view, setView] = useState<AutoSearchView | null>(null);
  const [walk, setWalk] = useState<FrontierView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateKey = `${status?.state ?? "off"}:${status?.newToday ?? 0}`;

  useEffect(() => {
    let current = true;
    readAutoSearch(campaign.id).then((v) => current && setView(v), () => undefined);
    frontierApi.read(campaign.id).then((w) => current && setWalk(w), () => current && setWalk(null));
    return () => { current = false; };
  }, [campaign.id, stateKey, refresh]);
  useEffect(() => setError(null), [campaign.id]);
  // While it is looking, nothing else tells the list when it stops: ask again every 8 seconds until it does.
  const looking = status?.state === "searching";
  useEffect(() => {
    if (!looking) return;
    const t = window.setInterval(() => refreshCampaign(campaign.id), 8000);
    return () => window.clearInterval(t);
  }, [looking, campaign.id]);

  const off = !status || status.state === "off";
  const mine = !view || view.holder !== "teammate";
  // While the competitors, or where their people worked before, are not all searched, the meter is about that part (SearchTree.tsx).
  const groups = walk?.tree?.competitors.length ? walk.tree.groups : null;
  const part = !groups ? null
    : groups.competitor.searched < groups.competitor.companies ? { words: "Competitors", ...groups.competitor }
    : groups.tree.searched < groups.tree.companies ? { words: "Where they worked before", ...groups.tree }
    : null;
  const needsSector = !!walk && walk.enabled !== false && walk.state === "needs_sector";

  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
      refreshCampaign(campaign.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const turnOn = () => {
    // Without the kind of companies to look in there is nothing to search through: the panel asks for it, with the rest filled in.
    if (needsSector || !view) return openAutoSearch(campaign.id, true);
    void run(async () => {
      setView(await saveAutoSearch(campaign.id, { ...view.settings, on: true }));
      // The company list is bought now that it is on, never for looking.
      await frontierApi.refresh(campaign.id).catch(() => undefined);
    });
  };
  const act = (action: "pause" | "resume") => void run(async () => setView(await actOnAutoSearch(campaign.id, action)));
  const settings = () => openAutoSearch(campaign.id, off);

  // The day's limit is set right here; a burst of presses is saved once.
  const [dayMax, setDayMax] = useState<number | null>(null);
  useEffect(() => setDayMax(null), [campaign.id]);
  useEffect(() => {
    if (dayMax === null || !view || dayMax === view.settings.dayMax) return;
    const t = window.setTimeout(() => void run(async () => setView(await saveAutoSearch(campaign.id, { ...view.settings, dayMax }))), 500);
    return () => window.clearTimeout(t);
  }, [dayMax]);

  const fresh = status?.newToday ?? 0;
  const unseen = walk?.newPeople ?? 0;
  const counts = walk && walk.enabled !== false && walk.counts.companies > 0 ? walk.counts : null;
  const mapping = !!walk && (walk.state === "mapping" || walk.map?.state === "mapping");
  const next = whenWords(status?.nextAt ?? null);
  const perDay = dayMax ?? view?.settings.dayMax ?? null;
  const cost = view ? `Up to ${perDay} a day, about ${view.creditsPerWeek} ${view.creditsPerWeek === 1 ? "credit" : "credits"} a week.` : null;
  // Where it stands: a radar that moves for each state, and a word or two; the sentences are in the (i).
  // People already waiting come first: a company list still being made behind them is no reason to say "Getting ready" (owner, 8 Dec).
  const scene: SceneState = off ? "off"
    : status.state === "searching" ? "looking"
    : status.state === "paused" ? "paused"
    : status.state === "resting" ? "ready"
    : status.state === "exhausted" ? "done"
    : mapping ? "looking"
    : "waiting";
  const words = { off: "", looking: mapping && status?.state !== "searching" ? "Getting ready" : "Looking", waiting: next ? `Next ${next}` : "On", ready: "Ready for you", paused: "Paused", done: "All searched" }[scene];
  const why = { off: "", looking: mapping && status?.state !== "searching" ? "Finding companies to start from. People come next." : "Looking for people now.", waiting: next ? `Next look ${next}.` : "On.", ready: "Waiting for you to review the people it found.", paused: "Paused. Nothing runs until you resume.", done: "Looked at every company it could find." }[scene];
  const progress = part ? `${part.words}: ${part.searched} of ${part.companies} searched.`
    : counts ? `${counts.searched.toLocaleString()} of ${counts.companies.toLocaleString()} companies searched.` : null;

  return (
    <section className="hx-as" data-state={off ? "off" : status.state} aria-label="Automated search">
      <div className="hx-as-h">
        <span className="hx-as-t">Automated search</span>
        <InfoTip label="What automated search does">
          <p>Finds new people for this role on its own, a few at a time.</p>
          {needsSector && off && <p>Pick the kind of companies to look in first.</p>}
          {why && <p>{why}</p>}
          {!off && progress && <small>{progress}</small>}
          {cost && <small>{cost}</small>}
          {!mine && <small>{view?.holderName ?? "A teammate"} runs this, so only they can change it.</small>}
        </InfoTip>
        {mine && (
          <Switch on={!off} disabled={busy} label={off ? "Turn automated search on" : "Turn automated search off"}
            onChange={(v) => (v ? turnOn() : void run(async () => setView(await saveAutoSearch(campaign.id, { on: false }))))} />
        )}
      </div>

      {!off && (
        <div className="hx-as-scene" role="status" aria-label={why}>
          <SearchScene state={scene} />
          <span className="hx-as-sw">
            <span className="hx-as-w">{words}</span>
            {fresh > 0 && <span className="hx-as-today"><CountUp value={fresh} /> found today</span>}
          </span>
        </div>
      )}
      {error && <p className="hx-as-err" role="alert">{error}</p>}

      <div className="hx-as-acts">
        {!mine && <span className="hx-as-st"><LockSimple size={13} />{view?.holderName ?? "A teammate"}</span>}
        {off && mine && perDay !== null && (
          <span className="hx-as-day">
            <Stepper value={perDay} range={AUTO_LIMITS.dayMax} label="New people a day at most" disabled={busy} onChange={setDayMax} />
            <span>a day</span>
          </span>
        )}
        {!off && status.state === "paused" && mine ? (
          <button type="button" className="hx-as-go" disabled={busy} onClick={() => act("resume")}><Play size={12} weight="fill" aria-hidden="true" />Resume</button>
        ) : !off && unseen > 0 ? (
          // "New" is the Sourced page's word for people nobody opened yet, so the count here is that one.
          <a className="hx-as-go" href="#/campaign/sourced">See {unseen} new<ArrowRight size={12} weight="bold" aria-hidden="true" /></a>
        ) : null}
        <button type="button" className="hx-as-gear" onClick={settings} aria-label="Automated search settings" title="Settings">
          <GearSix size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

export function RailDaily(props: Props) {
  if (props.campaign) return <CampaignRow campaign={props.campaign} refresh={props.refresh} />;
  return <RailDailyAll {...props} />;
}

function RailDailyAll({ campaign, chats, refresh, onOpenChat }: Props) {
  const [read, setRead] = useState<DailyRead | null>(null);
  const [dialog, setDialog] = useState(false);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let current = true;
    dailySearchApi
      .glance()
      // A read that fails after one was shown keeps what is on screen: the numbers are not worth a message.
      .then((r) => current && setRead(r))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [refresh, again]);

  /* Coming back to the tab: a morning may have run while it was away. */
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") setAgain((n) => n + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  const line = useMemo(() => dailyLine(read, campaign), [read, campaign?.id]);
  if (!line) return null;
  const chat = line.goes === "chat" && campaign ? dailyChatOf(chats, campaign.id) : null;
  const press = () => (chat ? onOpenChat(chat) : setDialog(true));
  const n = read?.search?.campaigns.length ?? 0;

  return (
    <>
      <section className="hx-as" data-state={line.state === "Off" ? "off" : line.state.toLowerCase()} aria-label="Automated search, all campaigns">
        <div className="hx-as-h">
          <span className="hx-as-t">Automated search</span>
          <InfoTip label="What automated search does">
            <p>Finds new people for your campaigns on its own.</p>
            <small>{line.state === "Off" ? "Open a campaign to turn it on there, or turn it on for all." : line.state === "On" && line.detail ? line.detail : "Paused. Nothing runs until you resume."}</small>
          </InfoTip>
        </div>
        {line.state !== "Off" && (line.today ?? 0) > 0 && <p className="hx-as-big"><span className="hx-as-n">{line.today}</span> found today</p>}
        <div className="hx-as-acts">
          {line.state !== "Off" && (
            <span className="hx-as-st">
              {line.state === "Paused" ? <><Pause size={13} weight="fill" />Paused</> : <><Play size={12} weight="fill" />On in {n}</>}
            </span>
          )}
          {line.state === "Off" ? (
            <button type="button" className="hx-as-go" onClick={press}>Turn on for all</button>
          ) : (
            <button type="button" className="hx-as-gear" onClick={press} aria-label="Automated search settings" title="Settings"><GearSix size={16} aria-hidden="true" /></button>
          )}
        </div>
      </section>
      <DailySearchDialog open={dialog} onClose={() => { setDialog(false); setAgain((n) => n + 1); }} />
    </>
  );
}
