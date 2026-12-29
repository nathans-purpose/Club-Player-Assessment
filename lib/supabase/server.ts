import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";
import { supabaseEnv } from "./env";
import { actionFetch } from "./visited-pages";

// Server Components, Server Actions and Route Handlers. Uses the signed-in
// user's session, so every query goes through RLS.
export async function createClient() {
  // Session handling reads the clock: outside a kept page (lib/navigation/keep-page.ts)
  // that waits for the click; inside one it runs at once, so the page can be loaded ahead.
  await io();
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();
  // In a Server Action, a write also empties the pages kept in the browser (./visited-pages.ts).
  const inAction = Boolean((await headers()).get("next-action"));

  return createServerClient(url, key, {
    ...(inAction ? { global: { fetch: actionFetch() } } : {}),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only. The
          // proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
