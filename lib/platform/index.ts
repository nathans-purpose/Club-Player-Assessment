import type { SupabaseClient } from "@supabase/supabase-js";

// Clubs by invitation (TJ, 2026-12-23): only platform admins may create a club
// while public.platform_settings.club_signup_open is false. The database
// enforces it (clubs_insert); these helpers only decide what the app shows.

export async function canCreateClub(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.rpc("can_create_club");
  return data === true;
}

export async function isPlatformAdmin(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.rpc("is_platform_admin");
  return data === true;
}

/** Whether anyone may create a club, readable signed out too. */
export async function isClubSignupOpen(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.from("platform_settings").select("club_signup_open").maybeSingle();
  return data?.club_signup_open === true;
}

/** Superadmin: also sees visitors, usage, every administrator's work and the change log. */
export async function isPlatformSuperadmin(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.rpc("is_platform_superadmin");
  return data === true;
}
