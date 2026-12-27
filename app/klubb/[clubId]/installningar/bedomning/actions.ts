"use server";

import { loadAssessmentSetup, loadClubContext } from "@/lib/assessment/data";
import { allAttributesList, isAssessmentMode, parseAssessmentList } from "@/lib/assessment/mode";
import { canEditAssessment } from "@/lib/assessment/setup";
import { type EditableCategory, validateCategories } from "@/lib/settings/categories";
import { loadEditableCategories } from "@/lib/settings/data";

export type SaveCategoriesResult =
  | { ok: true; active: EditableCategory[]; removed: EditableCategory[] }
  | { ok: false; message: string };

const NOT_ALLOWED = "Bara huvudtränaren och sportchefen ändrar hur spelarna bedöms.";
const FAILED = "Det gick inte att spara. Ladda om sidan och försök igen.";

/**
 * Per position, all attributes or the team's own list. Choosing the own list
 * for the first time starts it from all attributes, so it can be cut down.
 */
export async function setAssessmentMode(clubId: string, mode: unknown): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!isAssessmentMode(mode)) return { ok: false, message: "Okänt val." };
  const context = await loadClubContext(clubId);
  if (!context || !context.team || !(await canEditAssessment(context))) return { ok: false, message: NOT_ALLOWED };
  const { supabase, team } = context;
  if (mode === "custom" && Object.keys((await loadAssessmentSetup(supabase, team.id)).list).length === 0) {
    const { error } = await supabase.rpc("save_assessment_list", { p_team_id: team.id, p_list: allAttributesList() });
    if (error) return { ok: false, message: FAILED };
  }
  const { error } = await supabase.rpc("set_assessment_mode", { p_team_id: team.id, p_mode: mode });
  if (error) return { ok: false, message: FAILED };
  return { ok: true };
}

/** The team's own list, saved whole. */
export async function saveAssessmentList(clubId: string, input: unknown): Promise<{ ok: true } | { ok: false; message: string }> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { ok: false, message: FAILED };
  const list = parseAssessmentList(input);
  if (Object.keys(list).length !== Object.keys(input).length) return { ok: false, message: FAILED };
  if (Object.keys(list).length === 0) return { ok: false, message: "Välj minst en punkt." };
  const context = await loadClubContext(clubId);
  if (!context || !context.team || !(await canEditAssessment(context))) return { ok: false, message: NOT_ALLOWED };
  const { error } = await context.supabase.rpc("save_assessment_list", { p_team_id: context.team.id, p_list: list });
  if (error) return { ok: false, message: FAILED };
  return { ok: true };
}

/**
 * Saves the team's categories in one transaction (save_categories) and returns
 * them as stored, so new rows get their ids.
 */
export async function saveCategories(clubId: string, input: unknown): Promise<SaveCategoriesResult> {
  const checked = validateCategories(input);
  if (!checked.ok) return checked;

  const context = await loadClubContext(clubId);
  if (!context || !context.team || !(await canEditAssessment(context))) {
    return { ok: false, message: NOT_ALLOWED };
  }
  const { supabase, team } = context;

  const { error } = await supabase.rpc("save_categories", {
    p_team_id: team.id,
    p_categories: checked.categories.map((c) => ({
      id: c.id,
      name: c.name,
      question: c.question,
      subcategories: c.subcategories.map((s) => ({ id: s.id, name: s.name })),
    })),
  });
  if (error) return { ok: false, message: "Det gick inte att spara kategorierna. Ladda om sidan och försök igen." };

  return { ok: true, ...(await loadEditableCategories(supabase, team.id)) };
}
