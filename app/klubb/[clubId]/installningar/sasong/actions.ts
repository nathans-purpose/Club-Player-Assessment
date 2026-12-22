"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadClubContext } from "@/lib/assessment/data";
import { parseCalendarInput } from "@/lib/season/calendar";

export type CalendarState = { status: "idle" | "saved" | "error"; message?: string };

/**
 * Saves the active season's dates and training schedule. From Kom igång,
 * `next` is the following step and the admin goes there once it is saved.
 */
export async function saveSeasonCalendar(
  clubId: string,
  next: string | null,
  _prev: CalendarState,
  formData: FormData,
): Promise<CalendarState> {
  const context = await loadClubContext(clubId);
  if (!context) return { status: "error", message: "Du är inte inloggad längre. Logga in och försök igen." };
  if (context.role !== "admin") return { status: "error", message: "Bara klubbens admins kan ändra säsongens upplägg." };
  if (!context.season) return { status: "error", message: "Klubben har ingen aktiv säsong." };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("calendar") ?? ""));
  } catch {
    return { status: "error", message: "Något i formuläret ser inte rätt ut. Ladda om sidan och försök igen." };
  }
  const parsed = parseCalendarInput(raw);
  if (!parsed.ok) return { status: "error", message: parsed.message };

  if (parsed.label !== context.season.label && context.team) {
    const { count } = await context.supabase
      .from("seasons")
      .select("id", { count: "exact", head: true })
      .eq("team_id", context.team.id)
      .eq("label", parsed.label);
    if (count) return { status: "error", message: `Det finns redan en säsong som heter ${parsed.label}.` };
  }

  const { error } = await context.supabase.rpc("save_season_calendar", {
    p_season_id: context.season.id,
    p_label: parsed.label,
    p_has_cup: parsed.hasCup,
    p_confirm_days: parsed.confirmDays,
    p_dates: parsed.dates.map((d) => ({ kind: d.kind, on_date: d.date, exact: d.exact, note: d.note })),
    p_periods: parsed.periods.map((p) => ({
      name: p.name,
      from_month: p.fromMonth ? `${p.fromMonth}-01` : null,
      to_month: p.toMonth ? `${p.toMonth}-01` : null,
      weekdays: p.weekdays,
      per_week: p.perWeek,
    })),
  });
  if (error) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  revalidatePath(`/klubb/${clubId}`, "layout");
  // Only our own onboarding paths, never a URL from the form.
  if (next !== null && next.startsWith(`/kom-igang/${clubId}/`)) redirect(next);
  return { status: "saved" };
}
