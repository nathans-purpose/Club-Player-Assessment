// Who may do what in Matcher, Fys and Scouting. Mirrors the database's
// can_write_matches(), can_write_fitness(), can_write_availability() (20270105000000_simpler_roles.sql),
// can_scout(), set_player_details() and the squad_needs policy in
// supabase/migrations/20261222200000_staff_tabs.sql. Admins may always write.

import type { StaffArea } from "@/lib/playing-idea/staff";

export type StaffAccess = {
  writeMatches: boolean;
  writeFitness: boolean;
  writeAvailability: boolean;
  /** Read and write scouted players and reports. */
  scouting: boolean;
  /** Set how many players the club wants per position in coming seasons. */
  writeNeeds: boolean;
  /** Set birth year and contract year on own players. */
  writeDetails: boolean;
  /** Read and write opponent reports (can_scout_opponents() in 20261224000000_opponent_scouting.sql). */
  opponents: boolean;
};

const has = (area: StaffArea | null, areas: StaffArea[]) => Boolean(area && areas.includes(area));

export function staffAccess(area: StaffArea | null, isAdmin: boolean): StaffAccess {
  return {
    writeMatches: isAdmin || has(area, ["scouting", "coaching"]),
    writeFitness: isAdmin || has(area, ["coaching"]),
    writeAvailability: isAdmin || has(area, ["coaching"]),
    scouting: isAdmin || has(area, ["scouting", "sporting", "board", "coaching"]),
    writeNeeds: isAdmin || has(area, ["sporting", "board", "coaching"]),
    writeDetails: isAdmin || has(area, ["coaching", "sporting", "board"]),
    opponents: isAdmin || has(area, ["scouting", "coaching", "sporting"]),
  };
}
