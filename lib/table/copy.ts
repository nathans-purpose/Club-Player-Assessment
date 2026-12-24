import "server-only";
import type { LeagueTableCopy } from "@/components/league-table";
import { t } from "@/lib/i18n";

/** The table's column names, short and spelled out, through t() so a club's own wording applies. */
export function leagueTableCopy(): LeagueTableCopy {
  return {
    team: t("table.col.team", "Lag"),
    played: t("table.col.played", "S"),
    wins: t("table.col.wins", "V"),
    draws: t("table.col.draws", "O"),
    losses: t("table.col.losses", "F"),
    goals: t("table.col.goals", "Mål"),
    difference: t("table.col.difference", "+/−"),
    points: t("table.col.points", "P"),
    playedLong: t("table.col.playedLong", "Spelade matcher"),
    winsLong: t("table.col.winsLong", "Vinster"),
    drawsLong: t("table.col.drawsLong", "Oavgjorda"),
    lossesLong: t("table.col.lossesLong", "Förluster"),
    goalsLong: t("table.col.goalsLong", "Gjorda–insläppta mål"),
    differenceLong: t("table.col.differenceLong", "Målskillnad"),
    pointsLong: t("table.col.pointsLong", "Poäng"),
    up: t("table.zone.up", "uppflyttning"),
    down: t("table.zone.down", "nedflyttning"),
  };
}
