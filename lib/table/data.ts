import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { fetchStandings, FogisError } from "./fogis";
import { parseGames, parseRows, type LeagueTable } from "./model";

const SELECT = "id, name, kind, source, shown, rows, games, promoted, relegated, fetched_at, updated_at, sort_order";

type Supabase = ClubContext["supabase"];

function fromRow(r: Record<string, unknown>): LeagueTable {
  return {
    id: r.id as string,
    name: r.name as string,
    kind: r.kind === "cup" ? "cup" : "league",
    source: r.source === "fogis" ? "fogis" : "manual",
    shown: r.shown !== false,
    rows: parseRows(r.rows),
    games: parseGames(r.games),
    promoted: Number(r.promoted ?? 0),
    relegated: Number(r.relegated ?? 0),
    fetchedAt: (r.fetched_at as string | null) ?? null,
    updatedAt: r.updated_at as string,
  };
}

/** The team's tables for a season, leagues first; only the shown ones unless `all`. */
export async function loadTables(supabase: Supabase, teamId: string, seasonId: string, { all = false } = {}): Promise<LeagueTable[]> {
  let query = supabase.from("league_tables").select(SELECT).eq("team_id", teamId).eq("season_id", seasonId);
  if (!all) query = query.eq("shown", true);
  const { data } = await query.order("sort_order").order("created_at");
  return (data ?? []).map((r) => fromRow(r as Record<string, unknown>)).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "league" ? -1 : 1));
}

export type FogisLink = {
  fogisClubId: number | null;
  fogisClubName: string | null;
  keyHint: string | null;
  checkedAt: string | null;
  syncedAt: string | null;
  syncError: string | null;
};

/** The club's link to the FOGIS API, for admins (others get null). Never the key. */
export async function loadFogisLink(supabase: Supabase, clubId: string): Promise<FogisLink | null> {
  const { data } = await supabase
    .from("fogis_links")
    .select("fogis_club_id, fogis_club_name, key_hint, checked_at, synced_at, sync_error")
    .eq("club_id", clubId)
    .maybeSingle();
  if (!data) return null;
  return {
    fogisClubId: data.fogis_club_id,
    fogisClubName: data.fogis_club_name,
    keyHint: data.key_hint,
    checkedAt: data.checked_at,
    syncedAt: data.synced_at,
    syncError: data.sync_error,
  };
}

/** How old fetched tables may be before an admin's visit to Tabell fetches them again. */
const STALE_MS = 6 * 60 * 60 * 1000;

export function isStale(syncedAt: string | null, now = Date.now()): boolean {
  return !syncedAt || now - Date.parse(syncedAt) > STALE_MS;
}

/**
 * Fetches the team's tables from FOGIS and saves them. Only an admin can read
 * the club's key, so for anyone else this does nothing. Each competition goes
 * to the app's season with the same name ("2026"), else the active one; a
 * competition the admin has hidden stays hidden.
 */
export async function syncTeamTables(
  context: Pick<ClubContext, "supabase" | "club" | "seasons" | "activeSeason">,
  team: { id: string; fogisTeamId: number | null },
): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
  const { supabase } = context;
  if (!team.fogisTeamId) return { ok: false, message: "Välj vilket lag hos förbundet laget är." };
  const { data: key } = await supabase.rpc("fogis_key", { p_club_id: context.club.id });
  if (typeof key !== "string" || !key) return { ok: false, message: "Klubben har ingen nyckel från förbundet ännu." };
  const now = new Date().toISOString();
  try {
    const standings = await fetchStandings(key, team.fogisTeamId);
    let count = 0;
    for (const [index, s] of standings.entries()) {
      const season = context.seasons.find((x) => x.label === s.season) ?? context.activeSeason;
      if (!season) continue;
      const { error } = await supabase.from("league_tables").upsert(
        {
          team_id: team.id,
          season_id: season.id,
          name: s.name,
          kind: s.kind,
          source: "fogis",
          fogis_competition_id: s.competitionId,
          rows: s.rows,
          promoted: s.promoted,
          relegated: s.relegated,
          sort_order: index,
          fetched_at: now,
        },
        { onConflict: "season_id,fogis_competition_id" },
      );
      if (!error) count += 1;
    }
    await supabase.from("fogis_links").update({ synced_at: now, sync_error: null }).eq("club_id", context.club.id);
    return { ok: true, count };
  } catch (e) {
    const message = e instanceof FogisError ? e.message : "Det gick inte att hämta tabellen just nu.";
    await supabase.from("fogis_links").update({ synced_at: now, sync_error: message }).eq("club_id", context.club.id);
    return { ok: false, message };
  }
}

/**
 * What Tabell and Hem show: the season on screen, or, before its first table
 * is in (a new season), the latest earlier season's final table.
 */
export async function loadShownTables(
  context: Pick<ClubContext, "supabase" | "seasons" | "season">,
  teamId: string,
): Promise<{ tables: LeagueTable[]; seasonLabel: string | null; earlier: boolean }> {
  if (!context.season) return { tables: [], seasonLabel: null, earlier: false };
  const tables = await loadTables(context.supabase, teamId, context.season.id);
  if (tables.length) return { tables, seasonLabel: context.season.label, earlier: false };
  const current = context.seasons.findIndex((s) => s.id === context.season!.id);
  for (const s of context.seasons.slice(current + 1, current + 3)) {
    const older = await loadTables(context.supabase, teamId, s.id);
    if (older.length) return { tables: older, seasonLabel: s.label, earlier: true };
  }
  return { tables: [], seasonLabel: context.season.label, earlier: false };
}
