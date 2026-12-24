"use server";

import { revalidatePath } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { parseFeatures } from "@/lib/settings/features";
import { fetchClub, FogisError } from "@/lib/table/fogis";
import { syncTeamTables } from "@/lib/table/data";

export type TableSettingsState = { status: "idle" | "saved" | "error"; message?: string };

const NOT_ADMIN: TableSettingsState = { status: "error", message: "Bara klubbens admins kan ändra Tabell." };
const SIGNED_OUT: TableSettingsState = { status: "error", message: "Du är inte inloggad längre. Logga in och försök igen." };

async function adminContext(clubId: string) {
  const context = await loadClubContext(clubId);
  if (!context) return { error: SIGNED_OUT } as const;
  if (context.role !== "admin") return { error: NOT_ADMIN } as const;
  return { context } as const;
}

async function setFeature(context: NonNullable<Awaited<ReturnType<typeof loadClubContext>>>, on: boolean) {
  const features = parseFeatures(on ? [...context.club.features, "table"] : context.club.features.filter((f) => f !== "table"));
  return context.supabase.from("clubs").update({ features }).eq("id", context.club.id);
}

/** Tabell in the menu and on Hem, on or off. Turning it off keeps the key and the tables. */
export async function setTableShown(clubId: string, _prev: TableSettingsState, formData: FormData): Promise<TableSettingsState> {
  const { context, error } = await adminContext(clubId);
  if (error) return error;
  const { error: dbError } = await setFeature(context, formData.get("on") === "true");
  if (dbError) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { status: "saved" };
}

/**
 * Saves the club's key from the federation and tests it at once. A key that
 * works turns Tabell on and remembers which club it belongs to.
 */
export async function saveFogisKey(clubId: string, _prev: TableSettingsState, formData: FormData): Promise<TableSettingsState> {
  const { context, error } = await adminContext(clubId);
  if (error) return error;
  const key = String(formData.get("key") ?? "").trim();
  if (key.length < 8 || key.length > 200) return { status: "error", message: "Klistra in hela nyckeln från förbundets portal." };
  let club: Awaited<ReturnType<typeof fetchClub>>;
  try {
    club = await fetchClub(key);
  } catch (e) {
    return { status: "error", message: e instanceof FogisError ? e.message : "Det gick inte att testa nyckeln just nu." };
  }
  const { error: keyError } = await context.supabase.rpc("set_fogis_key", { p_club_id: clubId, p_key: key });
  if (keyError) return { status: "error", message: "Det gick inte att spara nyckeln. Försök igen." };
  await context.supabase
    .from("fogis_links")
    .update({ fogis_club_id: club.clubId, fogis_club_name: club.clubName, checked_at: new Date().toISOString() })
    .eq("club_id", clubId);
  if (!context.club.features.includes("table")) await setFeature(context, true);
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { status: "saved", message: club.clubName ? `Nyckeln fungerar. Den hör till ${club.clubName}.` : "Nyckeln fungerar." };
}

/** Removes the key. Tables already fetched stay, as typed-in history. */
export async function removeFogisKey(clubId: string): Promise<void> {
  const { context } = await adminContext(clubId);
  if (!context) return;
  await context.supabase.rpc("remove_fogis_key", { p_club_id: clubId });
  revalidatePath(`/klubb/${clubId}`, "layout");
}

/** Which of the federation's teams this team is; fetches its tables right away. */
export async function saveFogisTeam(clubId: string, teamId: string, _prev: TableSettingsState, formData: FormData): Promise<TableSettingsState> {
  const { context, error } = await adminContext(clubId);
  if (error) return error;
  const raw = Number(formData.get("fogisTeamId"));
  const fogisTeamId = Number.isInteger(raw) && raw > 0 ? raw : null;
  const { error: dbError } = await context.supabase.from("teams").update({ fogis_team_id: fogisTeamId }).eq("id", teamId).eq("club_id", clubId);
  if (dbError) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  if (!fogisTeamId) {
    revalidatePath(`/klubb/${clubId}`, "layout");
    return { status: "saved" };
  }
  const result = await syncTeamTables(context, { id: teamId, fogisTeamId });
  revalidatePath(`/klubb/${clubId}`, "layout");
  return result.ok ? { status: "saved", message: `Hämtade ${result.count} tävlingar.` } : { status: "error", message: result.message };
}

/** Which of the team's competitions Tabell and Hem show. */
export async function saveShownTables(clubId: string, _prev: TableSettingsState, formData: FormData): Promise<TableSettingsState> {
  const { context, error } = await adminContext(clubId);
  if (error) return error;
  const all = formData.getAll("table").map(String);
  const shown = new Set(formData.getAll("shown").map(String));
  for (const id of all) {
    const { error: dbError } = await context.supabase.from("league_tables").update({ shown: shown.has(id) }).eq("id", id);
    if (dbError) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  }
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { status: "saved", message: "Sparat." };
}
