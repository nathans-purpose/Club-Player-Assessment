import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClubNavData } from "@/lib/navigation/data";
import type { MenuItem } from "@/lib/navigation/menu";
import type { StaffArea } from "@/lib/playing-idea/staff";
import { cleanLayout, layoutArea } from "./custom";
import { homeLayout, type HomeSlot } from "./summary";

export type HomeChoice = {
  /** The role whose Hem is shown, for a member with several roles; null with one. */
  role: { area: StaffArea; name: string } | null;
  /** The menu the role's Hem follows: the cards a member may add come from it. */
  menu: readonly MenuItem[];
  /** The key the member's own Hem is saved under. */
  area: string;
  /** The staff area whose Hem is shown (null without a role): the dynamic Hem follows it. */
  roleArea: StaffArea | null;
  /** The role's own Hem (TJ's layouts), shown until the member changes it. */
  standard: HomeSlot[];
  /** The member's own Hem, when they have arranged one that can still be shown. */
  own: HomeSlot[] | null;
};

/**
 * Which Hem to show: the role asked for, else the one last chosen on this
 * device, else the main role; and the member's own arrangement of it, if any.
 */
export async function loadHomeChoice(
  supabase: SupabaseClient,
  clubId: string,
  nav: ClubNavData | null,
  wanted: (string | undefined)[],
): Promise<HomeChoice> {
  const roles = nav?.homeRoles ?? [];
  const role = wanted.map((w) => roles.find((r) => r.area === w)).find(Boolean) ?? roles[0] ?? null;
  const menu = role ? role.menu : (nav?.homeMenu ?? []);
  const areaOf = role ? role.area : (nav?.area ?? null);
  const area = layoutArea(areaOf);
  const { data } = await supabase.from("home_layouts").select("slots").eq("club_id", clubId).eq("area", area).maybeSingle();
  return {
    role: role ? { area: role.area, name: role.name } : null,
    menu,
    area,
    roleArea: areaOf,
    standard: homeLayout(menu, areaOf),
    own: data ? cleanLayout(data.slots, menu) : null,
  };
}
