/**
 * Pages of this console that have moved into the Superhyre app at app.superhyre.com, and candidate forms that have
 * moved to interview.superhyre.com.
 *
 * The app keeps the list (its CONSOLE_PAGES_MOVED setting) and the address table, and answers at /console-map
 * where an old console address now lives. The console asks once at start: a moved page goes to the app, anything
 * else opens here as before. If the app does not answer in time, the console opens as before.
 * See merge-console-into-app design D3 in the superhyre-interview-agent repo.
 */

export const APP_URL = (import.meta.env.VITE_APP_URL ?? "https://app.superhyre.com").replace(/\/$/, "");
/** Where candidates apply once the form has moved: interview.superhyre.com/apply/<key>. */
export const INTERVIEW_URL = (import.meta.env.VITE_INTERVIEW_URL ?? "https://interview.superhyre.com").replace(/\/$/, "");

/** How long the console waits for the app before opening as usual. */
const WAIT_MS = 1500;

/** Pages that never move: the client's review page and invites open here without asking. The candidate's form
    asks too, and moves to the interview site once the app lists it. */
const STAYS = /^#\/(review|invite|agent-preview)(\/|$|\?)/;

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/** The app address a console hash has moved to, or null to open it here. Only an address on the app is returned. */
export async function movedTo(
  hash: string, fetcher: Fetch = fetch, appUrl: string = APP_URL, interviewUrl: string = INTERVIEW_URL,
): Promise<string | null> {
  if (!hash || hash === "#" || STAYS.test(hash)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WAIT_MS);
  try {
    const res = await fetcher(`${appUrl}/console-map?hash=${encodeURIComponent(hash)}`, { signal: controller.signal });
    if (!res.ok) return null;
    const body = (await res.json()) as { to?: unknown };
    const to = typeof body?.to === "string" ? body.to : null;
    if (!to) return null;
    const url = new URL(to);
    if (url.origin === new URL(appUrl).origin) return url.toString();
    // A candidate's form, and only that, may go to the interview site.
    return url.origin === new URL(interviewUrl).origin && /^\/apply\/[^/]+$/.test(url.pathname) ? url.toString() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
