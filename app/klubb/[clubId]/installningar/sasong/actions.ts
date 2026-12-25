"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadClubContext } from "@/lib/assessment/data";
import { parseCalendarInput } from "@/lib/season/calendar";
import { isSeasonFormat } from "@/lib/season/chapter";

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
  if (!context.activeSeason) return { status: "error", message: "Klubben har ingen aktiv säsong." };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("calendar") ?? ""));
  } catch {
    return { status: "error", message: "Något i formuläret ser inte rätt ut. Ladda om sidan och försök igen." };
  }
  const parsed = parseCalendarInput(raw);
  if (!parsed.ok) return { status: "error", message: parsed.message };

  if (parsed.label !== context.activeSeason.label && context.team) {
    const { count } = await context.supabase
      .from("seasons")
      .select("id", { count: "exact", head: true })
      .eq("team_id", context.team.id)
      .eq("label", parsed.label);
    if (count) return { status: "error", message: `Det finns redan en säsong som heter ${parsed.label}.` };
  }

  const { error } = await context.supabase.rpc("save_season_calendar", {
    p_season_id: context.activeSeason.id,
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

export type FormatState = { status: "idle" | "saved" | "error"; message?: string };

/** How the club's seasons run. Applies from the next season on. */
export async function saveSeasonFormat(clubId: string, _prev: FormatState, formData: FormData): Promise<FormatState> {
  const context = await loadClubContext(clubId);
  if (!context) return { status: "error", message: "Du är inte inloggad längre. Logga in och försök igen." };
  if (context.role !== "admin") return { status: "error", message: "Bara klubbens admins kan ändra säsongstyp." };
  const format = formData.get("seasonFormat");
  if (!isSeasonFormat(format)) return { status: "error", message: "Välj hur er säsong går." };
  const month = format === "split" ? Number(formData.get("seasonStartMonth")) : 1;
  if (!Number.isInteger(month) || month < (format === "split" ? 2 : 1) || month > 12) {
    return { status: "error", message: "Välj vilken månad säsongen börjar." };
  }
  const { error } = await context.supabase
    .from("clubs")
    .update({ season_format: format, season_start_month: month })
    .eq("id", clubId);
  if (error) return { status: "error", message: "Det gick inte att spara. Försök igen." };
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { status: "saved" };
}
