// Who may open what is sent along with a message (TJ, 2026-12-29): an
// attachment never gives anyone more than they can open today. Each kind
// belongs to a part of the menu, and the reader must have that part (in their
// menu or under Fler sidor) on a team they reach. Opponent reports also need
// the right to read them (can_scout_opponents() in the database).

import { clubMenu, type MenuItem } from "@/lib/navigation/menu";
import type { StaffArea } from "@/lib/playing-idea/staff";
import { isStaffArea } from "@/lib/playing-idea/staff";
import type { ClubFeature } from "@/lib/settings/features";
import { staffAccess } from "@/lib/staff-tabs/access";
import type { AttachmentType } from "./tokens";

/** The menu part each kind belongs to. */
export const ATTACHMENT_MENU: Record<AttachmentType, MenuItem> = {
  plan: "training",
  tactic: "tactics",
  match: "match",
  assessment: "squad",
  opponent: "match",
};

/** What decides what a person may open: the parts in their menu, and whether they read opponent reports. */
export type Reach = { items: ReadonlySet<MenuItem>; opponents: boolean };

export function canOpenAttachment(type: AttachmentType, reach: Reach): boolean {
  if (!reach.items.has(ATTACHMENT_MENU[type])) return false;
  return type !== "opponent" || reach.opponents;
}

/**
 * Another person's reach on a team, from their roles: the menu the app would
 * give them there (with Fler sidor for admins).
 */
export function personReach(p: { isAdmin: boolean; areas: readonly string[]; reachesTeam: boolean; features?: readonly ClubFeature[] }): Reach {
  const areas = p.areas.filter(isStaffArea) as StaffArea[];
  const access = staffAccess(areas, p.isAdmin);
  const menu = clubMenu({
    areas,
    isAdmin: p.isAdmin,
    hasTeam: p.reachesTeam,
    canScout: access.scouting,
    features: p.features,
  });
  return { items: new Set([...menu.main, ...menu.more]), opponents: p.reachesTeam && access.opponents };
}

export const ATTACHMENT_KIND_LABEL: Record<AttachmentType, string> = {
  plan: "Träningsplan",
  tactic: "Taktik",
  match: "Match",
  assessment: "Bedömning",
  opponent: "Motståndarrapport",
};
