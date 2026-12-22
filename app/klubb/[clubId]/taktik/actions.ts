"use server";

import { revalidatePath } from "next/cache";
import { isUuid, loadClubContext, loadPlayers } from "@/lib/assessment/data";
import { tacticInput, tidy } from "@/lib/tactics/parse";
import type { Tactic } from "@/lib/tactics/model";

export type ActionResult = { ok: true } | { ok: false; message: string };

const SIGNED_OUT = "Du är inte inloggad längre. Logga in och försök igen.";
const NO_RIGHTS = "Din roll kan inte ändra taktiken. Be en tränare eller admin om hjälp.";

function failure(message: string): ActionResult {
  return { ok: false, message };
}

/** Saves a whole tactic (new or changed). The page sends it a moment after each change. */
export async function saveTactic(clubId: string, input: Tactic): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team) return failure(SIGNED_OUT);
  const parsed = tacticInput.safeParse(input);
  if (!parsed.success) return failure("Taktiken kunde inte läsas. Ladda om sidan och försök igen.");
  // Only the team's own players can be picked.
  const own = new Set((await loadPlayers(context.supabase, context.team.id)).map((p) => p.id));
  const t = tidy(parsed.data);
  const lineup = Object.fromEntries(Object.entries(t.lineup).filter(([, id]) => own.has(id)));
  const bench = [...new Set(t.bench)].filter((id) => own.has(id) && !Object.values(lineup).includes(id));

  const { error } = await context.supabase.from("team_tactics").upsert({
    id: t.id,
    team_id: context.team.id,
    name: t.name,
    formation_in: t.formationIn,
    formation_out: t.formationOut,
    mentality: t.mentality,
    lineup,
    roles: t.roles,
    bench,
    situations: t.situations,
    notes: t.notes || null,
    layout: t.layout,
  });
  if (error) {
    if (error.message.includes("row-level security") || error.code === "42501") return failure(NO_RIGHTS);
    return failure("Det gick inte att spara. Försök igen.");
  }
  revalidatePath(`/klubb/${clubId}/taktik`);
  return { ok: true };
}

export async function deleteTactic(clubId: string, tacticId: string): Promise<ActionResult> {
  const context = await loadClubContext(clubId);
  if (!context?.team || !isUuid(tacticId)) return failure(SIGNED_OUT);
  const { error, count } = await context.supabase
    .from("team_tactics")
    .delete({ count: "exact" })
    .eq("id", tacticId)
    .eq("team_id", context.team.id);
  if (error) return failure("Det gick inte att ta bort. Försök igen.");
  if (!count) return failure(NO_RIGHTS);
  revalidatePath(`/klubb/${clubId}/taktik`);
  return { ok: true };
}
