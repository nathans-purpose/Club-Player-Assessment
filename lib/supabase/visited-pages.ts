import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { revalidatePath } from "next/cache";

/*
 * Pages one has just visited are kept in the browser for 30 seconds
 * (staleTimes in next.config.ts), so going back to them is instant (TJ,
 * 2026-12-29). When something is saved, those copies may show what was there
 * before, so every Server Action that writes to the database empties them:
 * the browser then fetches each page again on the next visit. This is done
 * here, under every write, rather than in each action, so a new action can't
 * forget it.
 */

const quiet = new AsyncLocalStorage<true>();

/**
 * For saves that happen by themselves while someone types or drags (drafts,
 * live notes): they keep the visited pages, so the page being written in is
 * not fetched again after every few letters. Pages with such saves are never
 * kept (unstable_dynamicStaleTime = 0 on the page).
 */
export function keepVisitedPages<T>(save: () => Promise<T>): Promise<T> {
  return quiet.run(true, save);
}

/** Database functions that only read: calling them changes nothing. */
const READ_ONLY_RPC =
  /\/rpc\/(is_|can_|has_|my_|get_|load_|record_|platform_(people|clubs|admin_list|admin_workload|activity|request_accounts)|head_scout_id\b|site_stats\b|app_usage_stats\b|fogis_key\b|sponsor_names\b|scout_recipient_options\b|message_people_reach\b|invite_preview\b|club_invite_preview\b|club_scouts\b|club_member_emails\b|club_has_finance_receipts\b)/;

export function writes(method: string, url: string): boolean {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;
  // Keeping the session alive is not a save (and changes cookies, which empties the pages anyway).
  if (url.includes("/auth/v1/token")) return false;
  return !READ_ONLY_RPC.test(url);
}

/** fetch for the Supabase client inside a Server Action: a write empties the visited pages. */
export function actionFetch(): typeof fetch {
  let done = false;
  return (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const url = input instanceof Request ? input.url : String(input);
    if (!done && !quiet.getStore() && writes(method, url)) {
      done = true;
      revalidatePath("/", "layout");
    }
    return fetch(input, init);
  };
}
