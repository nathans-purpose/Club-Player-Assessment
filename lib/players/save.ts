import "server-only";
import { isBlankRow, reviewStatuses, type ReviewRow } from "@/lib/players/review";
import { isSquadGroup } from "@/lib/players/squad-groups";
import type { createClient } from "@/lib/supabase/server";

const MAX_PLAYERS = 200;

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Checks the reviewed rows from the players editor and saves them as players
 * of the team. Returns an error message for the admin, or null when saved.
 * Used both by Kom igång and by Trupp's own "Lägg till spelare" page.
 */
export async function saveReviewedPlayers(
  supabase: Supabase,
  teamId: string,
  formData: FormData,
  emptyMessage: string,
): Promise<string | null> {
  let input: unknown;
  try {
    input = JSON.parse(String(formData.get("rows") ?? "[]"));
  } catch {
    input = null;
  }
  if (!Array.isArray(input)) return "Listan kunde inte läsas. Försök igen.";

  const rows: ReviewRow[] = input
    .map((r) => ({
      shirtNumber: typeof r?.shirtNumber === "string" ? r.shirtNumber.trim() : "",
      fullName: typeof r?.fullName === "string" ? r.fullName.trim().replace(/\s+/g, " ") : "",
      squadGroup: isSquadGroup(r?.squadGroup) ? r.squadGroup : "",
    }))
    .filter((r) => !isBlankRow(r));

  if (rows.length === 0) return emptyMessage;
  if (rows.length > MAX_PLAYERS) return `Högst ${MAX_PLAYERS} spelare åt gången.`;
  if (rows.some((r) => !r.fullName)) return "Alla spelare behöver ett namn.";
  if (rows.some((r) => r.fullName.length > 100 || r.shirtNumber.length > 10)) {
    return "Ett namn eller nummer är för långt.";
  }

  const { data: existing } = await supabase.from("players").select("shirt_number, full_name").eq("team_id", teamId);
  const statuses = reviewStatuses(
    rows,
    (existing ?? []).map((p) => ({ shirtNumber: p.shirt_number, fullName: p.full_name })),
  );
  if (statuses.includes("dubblett")) return "Ta bort eller ändra dubbletterna innan du sparar.";

  const { error } = await supabase.from("players").insert(
    rows.map((r) => ({
      team_id: teamId,
      shirt_number: r.shirtNumber || null,
      full_name: r.fullName,
      squad_group: r.squadGroup || null,
    })),
  );
  return error ? "Det gick inte att spara spelarna. Försök igen." : null;
}
