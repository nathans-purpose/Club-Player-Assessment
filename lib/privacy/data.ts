import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { ClubExport, ExportRow } from "./export";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const ids = (rows: ExportRow[], key = "id") => rows.map((r) => r[key] as string);

/**
 * Everything the club owns, read as the signed-in admin, so RLS keeps it to
 * this club. Leaders' unsent drafts are visible only to their authors and are
 * not included; invite tokens are left out.
 */
export async function loadClubExport(supabase: Supabase, clubId: string): Promise<ClubExport> {
  const rows = async (query: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await query;
    if (error) throw new Error(`Export failed: ${error.message}`);
    return (data ?? []) as ExportRow[];
  };
  const none = (list: string[]) => list.length === 0;

  const [club] = await rows(
    supabase
      .from("clubs")
      .select("id, name, short_name, slug, crest_url, anonymous_leader_view, screen_friendly, created_at, updated_at")
      .eq("id", clubId),
  );
  const members = await rows(
    supabase.from("club_members").select("user_id, role, staff_role_id, invited_by, joined_at, created_at").eq("club_id", clubId),
  );
  const [profiles, invites, teams, identity, texts] = await Promise.all([
    none(ids(members, "user_id"))
      ? []
      : rows(supabase.from("profiles").select("id, full_name").in("id", ids(members, "user_id"))),
    rows(supabase.from("invites").select("id, email, role, expires_at, accepted_at, created_at").eq("club_id", clubId)),
    rows(supabase.from("teams").select("*").eq("club_id", clubId)),
    rows(supabase.from("club_identity").select("*").eq("club_id", clubId)),
    rows(supabase.from("ui_text_overrides").select("key, value, updated_at").eq("club_id", clubId)),
  ]);

  const teamIds = ids(teams);
  const [seasons, players, categories, targets] = none(teamIds)
    ? [[], [], [], []]
    : await Promise.all([
        rows(supabase.from("seasons").select("*").in("team_id", teamIds)),
        rows(supabase.from("players").select("*").in("team_id", teamIds)),
        rows(supabase.from("categories").select("*").in("team_id", teamIds)),
        rows(supabase.from("position_targets").select("*").in("team_id", teamIds)),
      ]);

  const seasonIds = ids(seasons);
  const [phases, stats, subcategories, assessments] = await Promise.all([
    none(seasonIds) ? [] : rows(supabase.from("season_phases").select("*").in("season_id", seasonIds)),
    none(seasonIds) ? [] : rows(supabase.from("player_season_stats").select("*").in("season_id", seasonIds)),
    none(ids(categories)) ? [] : rows(supabase.from("subcategories").select("*").in("category_id", ids(categories))),
    none(seasonIds) ? [] : rows(supabase.from("assessments").select("*").in("season_id", seasonIds)),
  ]);

  // Säsong: evaluations (submitted only, like assessments), results and plans.
  const seasonRows = (table: string, select = "*") =>
    none(seasonIds) ? Promise.resolve([]) : rows(supabase.from(table).select(select).in("season_id", seasonIds));
  const [areas, evaluations, reviews, matches, plans, priorities, squadPositions, squadPlayers, recruits] =
    await Promise.all([
      none(teamIds) ? [] : rows(supabase.from("evaluation_areas").select("*").in("team_id", teamIds)),
      none(seasonIds)
        ? []
        : rows(supabase.from("season_evaluations").select("*").in("season_id", seasonIds).eq("status", "submitted")),
      seasonRows("season_reviews"),
      seasonRows("season_matches"),
      seasonRows("season_plans"),
      seasonRows("plan_priorities"),
      seasonRows("squad_plan_positions"),
      seasonRows("squad_plan_players"),
      seasonRows("recruitment_targets"),
    ]);
  // How the season looks and the confirmed squad.
  const [seasonDates, trainingPeriods, squadDecisions, rosters, permissions] = await Promise.all([
    seasonRows("season_dates"),
    seasonRows("training_periods"),
    seasonRows("squad_decisions"),
    seasonRows("season_rosters"),
    rows(supabase.from("club_permissions").select("*").eq("club_id", clubId)),
  ]);
  // The board's part, as far as the exporting admin may read it (the board's own; nothing for an admin outside it).
  const [
    boardMeetings,
    boardDecisions,
    boardCalendar,
    boardBudgetLines,
    boardBudgetYears,
    boardFinanceEntries,
    boardSponsors,
    boardFinancePlans,
    clubStaff,
    clubStaffPay,
    boardYears,
    boardGoalReviews,
  ] = await Promise.all([
    rows(supabase.from("board_meetings").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_decisions").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_calendar_items").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_budget_lines").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_budget_years").select("*").eq("club_id", clubId)),
    // The entries, with where each receipt lies; the receipts themselves stay in Storage.
    rows(supabase.from("board_finance_entries").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_sponsors").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_finance_plans").select("*").eq("club_id", clubId)),
    rows(supabase.from("club_staff").select("*").eq("club_id", clubId)),
    rows(supabase.from("club_staff_pay").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_years").select("*").eq("club_id", clubId)),
    rows(supabase.from("board_goal_reviews").select("*").eq("club_id", clubId)),
  ]);
  const boardAgenda = none(ids(boardMeetings))
    ? []
    : await rows(supabase.from("board_agenda_items").select("*").in("meeting_id", ids(boardMeetings)));
  const evaluationRatings = none(ids(evaluations))
    ? []
    : await rows(supabase.from("season_evaluation_ratings").select("*").in("evaluation_id", ids(evaluations)));

  const assessmentIds = ids(assessments);
  const [scores, positions, attendance, attributeScores] = none(assessmentIds)
    ? [[], [], [], []]
    : await Promise.all([
        rows(supabase.from("assessment_scores").select("*").in("assessment_id", assessmentIds)),
        rows(supabase.from("assessment_positions").select("*").in("assessment_id", assessmentIds)),
        rows(supabase.from("assessment_attendance").select("*").in("assessment_id", assessmentIds)),
        rows(supabase.from("assessment_attribute_scores").select("*").in("assessment_id", assessmentIds)),
      ]);

  // The playing idea, as far as the exporting admin may read it: answers kept
  // to higher levels than the admin's own role stay out, like drafts.
  const [staffRoles, visibilityRules, ideaAnswers, ideaNotes, profilesByPosition] = await Promise.all([
    rows(supabase.from("staff_roles").select("*").eq("club_id", clubId)),
    rows(supabase.from("visibility_rules").select("*").eq("club_id", clubId)),
    none(teamIds) ? [] : rows(supabase.from("playing_idea_answers").select("*").in("team_id", teamIds)),
    none(teamIds) ? [] : rows(supabase.from("playing_idea_notes").select("*").in("team_id", teamIds)),
    none(teamIds) ? [] : rows(supabase.from("position_profiles").select("*").in("team_id", teamIds)),
  ]);

  // Matcher, Fys and Scouting. Scouted players come along only where the
  // exporting admin's role may read them (admins always may).
  const matchIds = ids(matches);
  const playerIds = ids(players);
  const [matchReports, sessions, ratings, availability, scouted, needs, opponentReports, opponentButtons, tactics, trainingPlans] = await Promise.all([
    none(matchIds) ? [] : rows(supabase.from("match_reports").select("*").in("match_id", matchIds)),
    none(teamIds) ? [] : rows(supabase.from("training_sessions").select("*").in("team_id", teamIds)),
    none(playerIds) ? [] : rows(supabase.from("fitness_ratings").select("*").in("player_id", playerIds)),
    none(playerIds) ? [] : rows(supabase.from("player_availability").select("*").in("player_id", playerIds)),
    none(teamIds) ? [] : rows(supabase.from("scouted_players").select("*").in("team_id", teamIds)),
    none(teamIds) ? [] : rows(supabase.from("squad_needs").select("*").in("team_id", teamIds)),
    none(teamIds) ? [] : rows(supabase.from("opponent_reports").select("*").in("team_id", teamIds)),
    none(teamIds) ? [] : rows(supabase.from("opponent_buttons").select("*").in("team_id", teamIds)),
    none(teamIds) ? [] : rows(supabase.from("team_tactics").select("*").in("team_id", teamIds)),
    none(teamIds) ? [] : rows(supabase.from("training_plans").select("*").in("team_id", teamIds)),
  ]);
  const reportIds = ids(matchReports);
  const [reportAspects, reportPlayers, absences, scoutReports, opponentEvents] = await Promise.all([
    none(reportIds) ? [] : rows(supabase.from("match_report_aspects").select("*").in("report_id", reportIds)),
    none(reportIds) ? [] : rows(supabase.from("match_report_players").select("*").in("report_id", reportIds)),
    none(ids(sessions)) ? [] : rows(supabase.from("training_absences").select("*").in("session_id", ids(sessions))),
    none(ids(scouted)) ? [] : rows(supabase.from("scout_reports").select("*").in("scouted_player_id", ids(scouted))),
    none(ids(opponentReports))
      ? []
      : rows(supabase.from("opponent_report_events").select("*").in("report_id", ids(opponentReports))),
  ]);

  const profileById = new Map(profiles.map((p) => [p.id as string, p]));
  return {
    exportedAt: new Date().toISOString(),
    club: club ?? null,
    tables: {
      members: members.map((m) => ({
        ...m,
        full_name: profileById.get(m.user_id as string)?.full_name ?? null,
      })),
      invites,
      teams,
      seasons,
      season_phases: phases,
      players,
      player_season_stats: stats,
      categories,
      subcategories,
      position_targets: targets,
      assessments,
      assessment_scores: scores,
      assessment_positions: positions,
      assessment_attendance: attendance,
      assessment_attribute_scores: attributeScores,
      evaluation_areas: areas,
      season_evaluations: evaluations,
      season_evaluation_ratings: evaluationRatings,
      season_reviews: reviews,
      season_matches: matches,
      season_plans: plans,
      plan_priorities: priorities,
      squad_plan_positions: squadPositions,
      squad_plan_players: squadPlayers,
      recruitment_targets: recruits,
      club_identity: identity,
      ui_text_overrides: texts,
      staff_roles: staffRoles,
      visibility_rules: visibilityRules,
      playing_idea_answers: ideaAnswers,
      playing_idea_notes: ideaNotes,
      position_profiles: profilesByPosition,
      match_reports: matchReports,
      match_report_aspects: reportAspects,
      match_report_players: reportPlayers,
      training_sessions: sessions,
      training_absences: absences,
      fitness_ratings: ratings,
      player_availability: availability,
      scouted_players: scouted,
      scout_reports: scoutReports,
      squad_needs: needs,
      opponent_reports: opponentReports,
      opponent_report_events: opponentEvents,
      opponent_buttons: opponentButtons,
      season_dates: seasonDates,
      training_periods: trainingPeriods,
      squad_decisions: squadDecisions,
      season_rosters: rosters,
      club_permissions: permissions,
      team_tactics: tactics,
      training_plans: trainingPlans,
      board_meetings: boardMeetings,
      board_agenda_items: boardAgenda,
      board_decisions: boardDecisions,
      board_calendar_items: boardCalendar,
      board_budget_lines: boardBudgetLines,
      board_budget_years: boardBudgetYears,
      board_finance_entries: boardFinanceEntries,
      board_sponsors: boardSponsors,
      board_finance_plans: boardFinancePlans,
      club_staff: clubStaff,
      club_staff_pay: clubStaffPay,
      board_years: boardYears,
      board_goal_reviews: boardGoalReviews,
    },
  };
}
