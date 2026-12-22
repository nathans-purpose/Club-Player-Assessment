import {
  ASSESSMENT_SELECT,
  type AssessmentRow,
  type ClubContext,
  type loadCategories,
} from "@/lib/assessment/data";
import type { FormState } from "@/lib/assessment/form";
import type { LeaderScale } from "@/lib/assessment/scale";
import { ATTENDANCE_LABELS, ATTENDANCE_VALUES } from "@/lib/calc";
import { t } from "@/lib/i18n";
import { matchSummary, othersStats } from "@/lib/player-profile/profile";
import { SQUAD_GROUP_LABELS, type SquadGroup } from "@/lib/players/squad-groups";
import { POSITION_GROUP_LABELS, POSITION_GROUPS } from "@/lib/playing-idea/attributes";
import { playerGroups } from "@/lib/playing-idea/fit";
import type { StaffArea } from "@/lib/playing-idea/staff";
import { POSITION_LABELS, POSITION_LEVEL_LABELS, type PositionCode } from "@/lib/positions";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { isMenuItemOff } from "@/lib/settings/features";
import { AVAILABILITY_LABELS, attendancePercent, QUALITIES, QUALITY_LABELS } from "@/lib/staff-tabs/fitness";
import {
  loadAvailability,
  loadFitnessRatings,
  loadMatchesWithReports,
  loadSessions,
  seasonWindow,
} from "@/lib/staff-tabs/data";
import { ProfileView } from "./profile-view";

type Categories = Awaited<ReturnType<typeof loadCategories>>;

/**
 * The player profile: everything about a player the leader has assessed, on
 * one screen. Opens instead of the step-by-step card once the leader's own
 * assessment is submitted, so the staff's numbers never sway a first answer.
 */
export async function PlayerProfile({
  context,
  player,
  initial,
  categories,
  phases,
  positions,
  area,
  scale,
  now = new Date(),
}: {
  context: ClubContext & { team: NonNullable<ClubContext["team"]>; season: NonNullable<ClubContext["season"]> };
  player: { id: string; shirt_number: string | null; full_name: string; squad_group: string | null };
  initial: FormState;
  categories: Categories;
  phases: { id: string; name: string }[];
  positions: PositionCode[];
  area: StaffArea | null;
  scale: LeaderScale;
  now?: Date;
}) {
  const { supabase, userId, club, team, season } = context;
  const clubId = club.id;
  const matchOn = !isMenuItemOff("match", club.features);
  const trainingOn = !isMenuItemOff("training", club.features);

  const [{ data: rows }, { data: details }, { data: clubRow }, availability, matches, calendar, fitness] =
    await Promise.all([
      supabase
        .from("assessments")
        .select(ASSESSMENT_SELECT)
        .eq("season_id", season.id)
        .eq("player_id", player.id)
        .eq("status", "submitted")
        .returns<AssessmentRow[]>(),
      supabase.from("players").select("birth_year, contract_until").eq("id", player.id).maybeSingle(),
      supabase.from("clubs").select("track_contracts").eq("id", clubId).maybeSingle(),
      loadAvailability(supabase, [player.id]),
      matchOn ? loadMatchesWithReports(supabase, season.id) : Promise.resolve(null),
      trainingOn ? loadSeasonCalendar(supabase, season.id) : Promise.resolve(null),
      trainingOn ? loadFitnessRatings(supabase, [player.id]) : Promise.resolve(null),
    ]);
  const { since, until } = seasonWindow(season, calendar?.dates.map((d) => d.date).sort()[0] ?? null);
  const sessions = trainingOn ? await loadSessions(supabase, team.id, since, until) : null;

  const assessments = rows ?? [];
  const others = assessments.filter((a) => a.leader_id !== userId);
  const anonymous = club.anonymousLeaderView;
  const { data: profiles } =
    anonymous || others.length === 0
      ? { data: [] }
      : await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in(
            "id",
            others.map((a) => a.leader_id),
          );
  const nameOf = (leaderId: string) => {
    const p = profiles?.find((x) => x.id === leaderId);
    return p?.full_name || p?.email?.split("@")[0] || t("combined.leader", "Ledare");
  };

  const squadGroup = player.squad_group as SquadGroup | null;
  const profile = categories.profile;
  const groups = profile
    ? [...new Set([...playerGroups(initial.positions, squadGroup), ...POSITION_GROUPS])].filter(
        (g) => Object.keys(profile[g]).length > 0,
      )
    : [];

  const birthYear = (details?.birth_year as number | null) ?? null;
  const contractUntil = clubRow?.track_contracts ? ((details?.contract_until as number | null) ?? null) : null;
  const status = availability.get(player.id) ?? null;
  const games = matches ? matchSummary(matches, player.id) : null;
  const trainingIds = sessions?.filter((s) => s.kind === "training").map((s) => s.id) ?? [];
  const absent = new Set((sessions ?? []).filter((s) => s.absent.includes(player.id)).map((s) => s.id));
  const attendance = sessions && trainingIds.length > 0 ? attendancePercent(trainingIds, absent) : null;
  const fit = fitness?.get(player.id) ?? {};

  return (
    <ProfileView
      clubId={clubId}
      playerId={player.id}
      player={{
        shirtNumber: player.shirt_number,
        name: player.full_name,
        squadGroup: squadGroup ? t(`squadGroup.${squadGroup}`, SQUAD_GROUP_LABELS[squadGroup]) : null,
        squadGroupCode: squadGroup,
        age: birthYear ? now.getFullYear() - birthYear : null,
        birthYear,
        contractUntil,
      }}
      seasonLabel={season.label}
      initial={initial}
      form={categories.form}
      profile={profile}
      groups={groups.map((g) => ({ group: g, label: t(`positionGroup.${g}`, POSITION_GROUP_LABELS[g]) }))}
      area={area}
      scale={scale}
      others={othersStats(assessments, userId)}
      staffCount={assessments.length}
      positions={positions}
      phases={phases}
      comments={others
        .filter((a) => a.comment)
        .map((a) => ({ by: anonymous ? null : nameOf(a.leader_id), text: a.comment as string }))}
      tiles={{
        availability: status ? t(`availability.${status}`, AVAILABILITY_LABELS[status]) : null,
        availabilityCode: status,
        matches: games,
        attendance,
        sessions: trainingIds.length,
        fitness: trainingOn
          ? QUALITIES.flatMap((q) =>
              fit[q] ? [{ label: t(`quality.${q}`, QUALITY_LABELS[q]), rating: fit[q].rating }] : [],
            )
          : null,
      }}
      links={{
        list: `/klubb/${clubId}/trupp`,
        card: `/klubb/${clubId}/spelare/${player.id}?vy=kort`,
        combined: `/klubb/${clubId}/spelare/${player.id}/samlad`,
      }}
      copy={{
        back: t("profile.back", "← Truppen"),
        positions: t("profile.positions", "Dina positioner"),
        positionsInfo: t(
          "profile.positionsInfo",
          "Tryck på en position för att ändra hur bra den funkar för spelaren. Färgen visar din nivå.",
        ),
        fitTitle: t("profile.fitTitle", "Passar spelidén"),
        fitInfo: t(
          "profile.fitInfo",
          "Hur väl spelaren passar varje position i er kravprofil, 1–10. Välj en position för att se vilka egenskaper den kräver.",
        ),
        you: t("profile.you", "Du"),
        staff: t("profile.staff", "Staben"),
        ratingsInfo: t(
          "profile.ratingsInfo",
          "Din siffra är den färgade. Tryck på den för att ändra. Staben är snittet av alla ledares inskickade bedömningar, din inräknad.",
        ),
        legendKey: t("profile.legendKey", "Viktigt"),
        legendGood: t("profile.legendGood", "Bra att ha"),
        add: t("profile.add", "Lägg till egenskap"),
        addInfo: t("profile.addInfo", "Bedöm fler egenskaper än positionen kräver, för en mer detaljerad bild."),
        remove: t("profile.remove", "Ta bort betyget"),
        notRated: t("profile.notRated", "inte bedömd"),
        notYours: t("profile.notYours", "Din roll i staben bedömer inte den här egenskapen."),
        teamTop: t("card.scale.team", "Högst i laget"),
        ageValue: t("profile.ageValue", "{age} år (född {year})"),
        contract: t("profile.contract", "Kontrakt till"),
        assessedByValue: t("profile.assessedByValue", "bedömd av {count} i staben"),
        yourComment: t("profile.yourComment", "Din kommentar"),
        commentPlaceholder: t("profile.commentPlaceholder", "Skriv en kommentar om spelaren …"),
        staffComments: t("profile.staffComments", "Stabens kommentarer"),
        noComments: t("profile.noComments", "Inga kommentarer än."),
        availability: t("profile.availability", "Tillgänglig"),
        availabilityNone: t("profile.availabilityNone", "Inte registrerat"),
        form: t("profile.form", "Form"),
        formInfo: t("profile.formInfo", "Matchbetyg från analytikerns matchrapporter, de senaste fem matcherna."),
        formNone: t("profile.formNone", "Inga matchbetyg än"),
        formAvg: t("profile.formAvg", "snitt {avg}"),
        training: t("profile.training", "Träning"),
        trainingValue: t("profile.trainingValue", "närvaro, {count} pass"),
        trainingNone: t("profile.trainingNone", "Ingen närvaro registrerad"),
        yourEstimate: t("profile.yourEstimate", "Din uppskattning"),
        unknown: t("card.attendance.unknown", "Vet ej"),
        fitness: t("profile.fitness", "Fys"),
        fitnessNone: t("profile.fitnessNone", "Inga fystester än"),
        season: t("profile.season", "Säsongen"),
        seasonMatches: t("profile.seasonMatches", "Matcher"),
        seasonStarts: t("profile.seasonStarts", "Från start"),
        seasonMinutes: t("profile.seasonMinutes", "Minuter"),
        seasonRating: t("profile.seasonRating", "Snittbetyg"),
        average: t("profile.average", "Snitt av betygen"),
        stepByStep: t("profile.stepByStep", "Steg för steg"),
        combined: t("profile.combined", "Samlad bedömning"),
        saving: t("card.saving", "Sparar …"),
        saved: t("profile.saved", "Sparat och inskickat"),
        saveFailed: t("profile.saveFailed", "Kunde inte spara. Försök igen."),
        lastPosition: t("profile.lastPosition", "Spelaren behöver minst en position."),
        close: t("common.close", "Stäng"),
        pitchLabel: t("card.positions.pitch", "Planen, välj positioner"),
        positionNone: t("card.positions.none", "inte vald"),
        positionsTitle: t("card.positions.title", "Positioner"),
        levels: Object.fromEntries(
          Object.entries(POSITION_LEVEL_LABELS).map(([k, v]) => [k, t(`positionLevel.${k}`, v)]),
        ) as typeof POSITION_LEVEL_LABELS,
        positionLabels: Object.fromEntries(
          Object.entries(POSITION_LABELS).map(([k, v]) => [k, t(`position.${k}`, v)]),
        ) as typeof POSITION_LABELS,
        attendanceOptions: ATTENDANCE_VALUES.map((value) => ({
          value,
          label: t(`attendance.${value}`, ATTENDANCE_LABELS[value]),
        })),
      }}
    />
  );
}
