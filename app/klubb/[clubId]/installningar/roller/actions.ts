"use server";

import { refresh } from "next/cache";
import { loadClubContext } from "@/lib/assessment/data";
import { isPart, isStaffArea, isStaffLevel } from "@/lib/playing-idea/staff";

export type ActionResult = { ok: true } | { ok: false; message: string };

const FAILED = "Det gick inte att spara. Försök igen.";
const ADMINS_ONLY = "Bara klubbens admins kan ändra roller och behörigheter.";

async function admin(clubId: string) {
  const context = await loadClubContext(clubId);
  return context?.role === "admin" ? context : null;
}

/** Adds a role (no id) or changes one. Built-in roles keep their key. */
export async function saveRole(
  clubId: string,
  input: { id?: string; name: string; level: number; area: string },
): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context) return { ok: false, message: ADMINS_ONLY };
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 40) return { ok: false, message: "Rollen behöver ett namn på högst 40 tecken." };
  if (!isStaffLevel(input.level) || !isStaffArea(input.area)) return { ok: false, message: FAILED };
  const row = { name, level: input.level, area: input.area };
  const { error } = input.id
    ? await context.supabase.from("staff_roles").update(row).eq("id", input.id).eq("club_id", clubId)
    : await context.supabase.from("staff_roles").insert({ ...row, club_id: clubId, sort_order: 100 });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

export async function deleteRole(clubId: string, roleId: string): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context) return { ok: false, message: ADMINS_ONLY };
  const { error, count } = await context.supabase
    .from("staff_roles")
    .delete({ count: "exact" })
    .eq("id", roleId)
    .eq("club_id", clubId);
  if (error || count === 0) return { ok: false, message: "Klubbens egna roller kan tas bort, de inbyggda kan bara byta namn." };
  refresh();
  return { ok: true };
}

export async function setMemberRole(clubId: string, userId: string, roleId: string | null): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context) return { ok: false, message: ADMINS_ONLY };
  const { error } = await context.supabase
    .from("club_members")
    .update({ staff_role_id: roleId })
    .eq("club_id", clubId)
    .eq("user_id", userId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/**
 * Gives a member a further role beside the main one, or takes it away (TJ,
 * 2026-12-25: one person can be several roles). The rights add up.
 */
export async function setMemberExtraRole(clubId: string, userId: string, roleId: string, held: boolean): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context) return { ok: false, message: ADMINS_ONLY };
  const { error } = held
    ? await context.supabase
        .from("club_member_roles")
        .upsert({ club_id: clubId, user_id: userId, staff_role_id: roleId }, { onConflict: "club_id,user_id,staff_role_id", ignoreDuplicates: true })
    : await context.supabase
        .from("club_member_roles")
        .delete()
        .eq("club_id", clubId)
        .eq("user_id", userId)
        .eq("staff_role_id", roleId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** One box in the matrix: may members with this role read this part? */
export async function setRule(clubId: string, part: string, roleId: string, allowed: boolean): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context || !isPart(part)) return { ok: false, message: ADMINS_ONLY };
  const { error } = allowed
    ? await context.supabase
        .from("visibility_rules")
        .upsert({ club_id: clubId, part, staff_role_id: roleId }, { onConflict: "club_id,part,staff_role_id" })
    : await context.supabase.from("visibility_rules").delete().eq("club_id", clubId).eq("part", part).eq("staff_role_id", roleId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Who may do what outside the playing idea, per role: confirm the squad, and read the board's part (Styrelse). */
export async function setPermission(clubId: string, permission: string, roleId: string, allowed: boolean): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context || (permission !== "confirm_squad" && permission !== "read_board")) return { ok: false, message: ADMINS_ONLY };
  const { error } = allowed
    ? await context.supabase
        .from("club_permissions")
        .upsert({ club_id: clubId, permission, staff_role_id: roleId }, { onConflict: "club_id,permission,staff_role_id" })
    : await context.supabase
        .from("club_permissions")
        .delete()
        .eq("club_id", clubId)
        .eq("permission", permission)
        .eq("staff_role_id", roleId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

export async function setMayRestrict(clubId: string, part: string, allowed: boolean): Promise<ActionResult> {
  const context = await admin(clubId);
  if (!context || !isPart(part)) return { ok: false, message: ADMINS_ONLY };
  const { error } = await context.supabase
    .from("visibility_parts")
    .upsert({ club_id: clubId, part, author_may_restrict: allowed }, { onConflict: "club_id,part" });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}
