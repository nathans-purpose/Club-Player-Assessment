"use server";

import { refresh } from "next/cache";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES, isGameFormat } from "@/lib/onboarding/defaults";
import { currentSeason } from "@/lib/season/chapter";
import { cleanTeamNames, suggestedFormat, suggestedMinors } from "@/lib/teams/age-groups";

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

const FAILED = "Det gick inte att spara. Försök igen.";
const ADMINS_ONLY = "Bara föreningens admins kan ändra lagen och vem som når dem.";

async function admin(clubId: string) {
  if (!isUuid(clubId)) return null;
  const context = await loadClubContext(clubId);
  return context?.role === "admin" ? context : null;
}

/**
 * Adds one or more teams, each with its first season (the club's current
 * one). copyFrom: a team whose assessment set-up and open playing idea the
 * new teams start from; null = the app's defaults.
 */
export async function addTeams(clubId: string, names: string[], copyFrom: string | null): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context) return { ok: false, message: ADMINS_ONLY };
  if (copyFrom && !context.teams.some((t) => t.id === copyFrom)) return { ok: false, message: FAILED };
  const { data: existing } = await context.supabase.from("teams").select("name").eq("club_id", clubId);
  const clean = cleanTeamNames(names, (existing ?? []).map((t) => t.name as string));
  if (clean.length === 0) return { ok: false, message: "Välj eller skriv minst ett lag som inte redan finns." };
  if (clean.length > 30) return { ok: false, message: "Lägg till högst 30 lag åt gången." };
  const season = currentSeason(context.club.seasonFormat, context.club.seasonStartMonth, new Date());
  for (const name of clean) {
    const format = suggestedFormat(name);
    const { error } = await context.supabase.rpc("create_team", {
      p_club_id: clubId,
      p_name: name,
      p_game_format: format,
      p_has_minors: suggestedMinors(name),
      p_season_label: season.label,
      p_starts_on: season.startsOn,
      p_ends_on: season.endsOn,
      p_phases: DEFAULT_PHASES,
      p_position_targets: DEFAULT_FORMATIONS[format].targets,
      p_categories: DEFAULT_CATEGORIES,
      p_copy_from: copyFrom,
    });
    if (error) return { ok: false, message: FAILED };
  }
  refresh();
  return { ok: true, message: clean.length === 1 ? `${clean[0]} är tillagt.` : `${clean.length} lag är tillagda.` };
}

/** Saves the admin's order of the club's teams (top = first in the switcher). */
export async function orderTeams(clubId: string, teamIds: string[]): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context) return { ok: false, message: ADMINS_ONLY };
  const known = new Set(context.teams.map((t) => t.id));
  if (teamIds.length !== known.size || !teamIds.every((id) => known.has(id))) return { ok: false, message: FAILED };
  const results = await Promise.all(
    teamIds.map((id, i) => context.supabase.from("teams").update({ sort_order: (i + 1) * 10 }).eq("id", id).eq("club_id", clubId)),
  );
  if (results.some((r) => r.error)) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Name, game format and whether the team has players under 18. */
export async function updateTeam(
  clubId: string,
  teamId: string,
  input: { name: string; gameFormat: number; hasMinors: boolean },
): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context || !isUuid(teamId)) return { ok: false, message: ADMINS_ONLY };
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 60) return { ok: false, message: "Laget behöver ett namn på högst 60 tecken." };
  if (!isGameFormat(input.gameFormat)) return { ok: false, message: FAILED };
  const { error } = await context.supabase
    .from("teams")
    .update({ name, game_format: input.gameFormat, has_minors: input.hasMinors })
    .eq("id", teamId)
    .eq("club_id", clubId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Every team (as today) or only the teams set below for this person. */
export async function setAllTeams(clubId: string, userId: string, allTeams: boolean): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context || !isUuid(userId)) return { ok: false, message: ADMINS_ONLY };
  const { error } = await context.supabase
    .from("club_members")
    .update({ all_teams: allTeams })
    .eq("club_id", clubId)
    .eq("user_id", userId)
    .neq("role", "admin");
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** One person's access to one team: works in it, may look, or none. */
export async function setTeamAccess(
  clubId: string,
  userId: string,
  teamId: string,
  level: "member" | "viewer" | null,
): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context || !isUuid(userId) || !isUuid(teamId)) return { ok: false, message: ADMINS_ONLY };
  const { error } = level
    ? await context.supabase
        .from("team_access")
        .upsert({ club_id: clubId, team_id: teamId, user_id: userId, level }, { onConflict: "team_id,user_id" })
    : await context.supabase.from("team_access").delete().eq("team_id", teamId).eq("user_id", userId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}
