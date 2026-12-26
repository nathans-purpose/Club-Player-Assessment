// Who may do what in Matcher, Fys and Scouting. Mirrors the database's
// can_write_matches(), can_write_fitness(), can_write_availability(),
// can_scout(), set_player_details() and the squad_needs policy in
// supabase/migrations/20261222200000_staff_tabs.sql. Admins may always write.

import type { StaffArea } from "@/lib/playing-idea/staff";

export type StaffAccess = {
  writeMatches: boolean;
  writeFitness: boolean;
  writeAvailability: boolean;
  /** Record absences for other reasons than injury: can_write_absence() in 20270207000000_player_absences.sql. */
  writeAbsence: boolean;
  /** Read and record injuries and illness (health data). Only the medical role, not admins: can_read_health() in 20270127000000_player_injuries.sql. */
  health: boolean;
  /** Read and write scouted players and reports. */
  scouting: boolean;
  /** Set how many players the club wants per position in coming seasons. */
  writeNeeds: boolean;
  /** Set birth year and contract year on own players. */
  writeDetails: boolean;
  /** Read and write opponent reports (can_scout_opponents() in 20261224000000_opponent_scouting.sql). */
  opponents: boolean;
};

/** One area, or every area of a person who holds several roles (their rights add up). */
type Areas = StaffArea | readonly StaffArea[] | null | undefined;

const has = (area: Areas, areas: StaffArea[]) =>
  Boolean(area) && (typeof area === "string" ? areas.includes(area) : (area ?? []).some((a) => areas.includes(a)));

export function staffAccess(area: Areas, isAdmin: boolean): StaffAccess {
  return {
    writeMatches: isAdmin || has(area, ["scouting", "coaching"]),
    writeFitness: isAdmin || has(area, ["coaching"]),
    writeAvailability: isAdmin || has(area, ["medical"]),
    writeAbsence: isAdmin || has(area, ["coaching", "sporting"]),
    health: has(area, ["medical"]),
    scouting: isAdmin || has(area, ["scouting", "sporting", "board", "coaching"]),
    writeNeeds: isAdmin || has(area, ["sporting", "board", "coaching"]),
    writeDetails: isAdmin || has(area, ["coaching", "sporting", "board"]),
    opponents: isAdmin || has(area, ["scouting", "coaching", "sporting"]),
  };
}
