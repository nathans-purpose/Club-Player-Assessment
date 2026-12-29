import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Supabase with the project's secret key: bypasses RLS and can create
 * accounts. Used ONLY by lib/accounts.ts to create invited people's accounts
 * and set their passwords, always after the signed-in user's own client (and
 * so RLS) has shown they may invite. Never import it anywhere else.
 *
 * Returns null when the key is not set (SUPABASE_SECRET_KEY, Vercel →
 * Settings → Environment Variables), so invitations still work for people
 * who already have an account.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
