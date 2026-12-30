import "server-only";
import { cacheLife } from "next/cache";

/** A page's address query (?vy=…, ?flik=…), passed on as a plain object. */
export type SearchQuery = Record<string, string | string[] | undefined>;

/**
 * For a page's content inside "use cache: private" (TJ, 2026-12-29: load
 * everything once, then click around without waiting). The browser keeps the
 * content for five minutes, so the menu can load the person's pages in the
 * background (warm-pages.tsx) and a click shows them at once. Nothing is kept
 * on the server. A save empties it (lib/supabase/visited-pages.ts), and so
 * does switching team or season or signing out.
 */
export function keepPage() {
  cacheLife({ stale: 300, revalidate: 300, expire: 900 });
}
