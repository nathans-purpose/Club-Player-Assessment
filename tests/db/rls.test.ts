import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Two clubs with identical shapes, so every table has rows in both.
// "A" is the club under test; "B" is the second test club that A's users must
// never see or touch.

type Club = {
  clubId: string;
  teamId: string;
  seasonId: string;
  phaseId: string;
  playerIds: string[];
  categoryId: string;
  subcategoryId: string;
  draftAssessmentId: string;
  submittedAssessmentId: string;
  areaId: string;
  draftEvaluationId: string;
  submittedEvaluationId: string;
};

let db: Client;
let drop: () => Promise<void>;

const users = {} as Record<
  "aAdmin" | "aLeader" | "aLeader2" | "bAdmin" | "bLeader" | "outsider",
  string
>;
let A: Club;
let B: Club;

async function createClub(adminId: string, leaderIds: string[], name: string): Promise<Club> {
  // Created through RLS as the admin, so the creator-becomes-admin trigger runs.
  const clubId = await asUser(
    db,
    adminId,
    async (q) => {
      const { rows } = await q<{ id: string }>(
        "insert into clubs (name, slug, created_by) values ($1, $2, $3) returning id",
        [name, name.toLowerCase().replace(/\s+/g, "-"), adminId],
      );
      return rows[0].id;
    },
    { commit: true },
  );

  const one = async (sql: string, params: unknown[]) =>
    (await db.query<{ id: string }>(sql, params)).rows[0].id;

  for (const leaderId of leaderIds) {
    await db.query(
      "insert into club_members (club_id, user_id, role, invited_by) values ($1, $2, 'leader', $3)",
      [clubId, leaderId, adminId],
    );
  }
  const teamId = await one(
    "insert into teams (club_id, name, game_format) values ($1, 'Herr A', 11) returning id",
    [clubId],
  );
  const seasonId = await one(
    "insert into seasons (team_id, label, match_count) values ($1, '2026', 22) returning id",
    [teamId],
  );
  const phaseId = await one(
    "insert into season_phases (season_id, name, sort_order) values ($1, 'Försäsong', 1) returning id",
    [seasonId],
  );
  const playerIds = [
    await one(
      "insert into players (team_id, shirt_number, full_name, squad_group) values ($1, '1', 'Testspelare Ett', 'MV') returning id",
      [teamId],
    ),
    await one(
      "insert into players (team_id, shirt_number, full_name, squad_group) values ($1, '9', 'Testspelare Två', 'AN') returning id",
      [teamId],
    ),
  ];
  await db.query(
    "insert into player_season_stats (player_id, season_id, matches, goals) values ($1, $2, 10, 3)",
    [playerIds[1], seasonId],
  );
  const categoryId = await one(
    "insert into categories (team_id, name, question, sort_order) values ($1, 'Teknik', 'Hur bra är tekniken?', 1) returning id",
    [teamId],
  );
  const subcategoryId = await one(
    "insert into subcategories (category_id, name, sort_order) values ($1, 'Passningar', 1) returning id",
    [categoryId],
  );
  await db.query("insert into position_targets (team_id, position_code, target_count) values ($1, 'MV', 1)", [
    teamId,
  ]);
  await db.query("insert into club_identity (club_id, tone_words) values ($1, '{modig}')", [clubId]);
  await db.query("insert into ui_text_overrides (club_id, key, value) values ($1, 'nav.overview', 'Start')", [
    clubId,
  ]);
  await db.query("insert into invites (club_id, email, role) values ($1, 'ny@example.test', 'leader')", [clubId]);

  // One draft by the first leader and one submitted by the admin, with children.
  const draftAssessmentId = await one(
    "insert into assessments (season_id, player_id, leader_id, status, comment) values ($1, $2, $3, 'draft', 'utkast') returning id",
    [seasonId, playerIds[0], leaderIds[0]],
  );
  const submittedAssessmentId = await one(
    "insert into assessments (season_id, player_id, leader_id, status, comment) values ($1, $2, $3, 'submitted', 'klar') returning id",
    [seasonId, playerIds[0], adminId],
  );
  for (const assessmentId of [draftAssessmentId, submittedAssessmentId]) {
    await db.query(
      "insert into assessment_scores (assessment_id, category_id, subcategory_id, score) values ($1, $2, $3, 7)",
      [assessmentId, categoryId, subcategoryId],
    );
    await db.query(
      "insert into assessment_positions (assessment_id, position_code, level) values ($1, 'MV', 3)",
      [assessmentId],
    );
    await db.query(
      "insert into assessment_attribute_scores (assessment_id, attribute_key, score) values ($1, 'heading', 7)",
      [assessmentId],
    );
    await db.query(
      "insert into assessment_attendance (assessment_id, phase_id, value) values ($1, $2, 80)",
      [assessmentId, phaseId],
    );
  }

  // Säsong: evaluations (draft and submitted, like assessments) and the plan.
  const areaId = await one("select id from evaluation_areas where team_id = $1 order by sort_order limit 1", [teamId]);
  const draftEvaluationId = await one(
    "insert into season_evaluations (season_id, leader_id, status, strengths) values ($1, $2, 'draft', '{Utkast}') returning id",
    [seasonId, leaderIds[0]],
  );
  const submittedEvaluationId = await one(
    "insert into season_evaluations (season_id, leader_id, status, strengths) values ($1, $2, 'submitted', '{Press}') returning id",
    [seasonId, adminId],
  );
  for (const evaluationId of [draftEvaluationId, submittedEvaluationId]) {
    await db.query(
      "insert into season_evaluation_ratings (evaluation_id, area_id, score, training) values ($1, $2, 6, 'too_little')",
      [evaluationId, areaId],
    );
  }
  await db.query("insert into season_reviews (season_id, final_position) values ($1, 4)", [seasonId]);
  await db.query(
    "insert into season_matches (season_id, round, opponent, venue, goals_for, goals_against) values ($1, 1, 'Testlag', 'home', 2, 1)",
    [seasonId],
  );
  await db.query("insert into season_plans (season_id, goal) values ($1, 'Topp tre')", [seasonId]);
  await db.query("insert into plan_priorities (season_id, area) values ($1, 'Fasta situationer')", [seasonId]);
  await db.query("insert into squad_plan_positions (season_id, position_code, wanted_count) values ($1, 'MV', 2)", [
    seasonId,
  ]);
  await db.query(
    "insert into squad_plan_players (season_id, player_id, status, position_code) values ($1, $2, 'key', 'MV')",
    [seasonId, playerIds[0]],
  );
  await db.query(
    "insert into recruitment_targets (season_id, full_name, position_code) values ($1, 'Extern Spelare', 'A')",
    [seasonId],
  );

  // Identitet: an answer, a note and the requirement profile.
  await db.query(
    "insert into playing_idea_answers (team_id, question_key, part, value, author_id) values ($1, 'game.build_up', 'game', 'direct', $2)",
    [teamId, adminId],
  );
  await db.query(
    "insert into playing_idea_notes (team_id, part, body, author_id) values ($1, 'club_line', 'Ungt lag', $2)",
    [teamId, adminId],
  );
  await db.query(
    "insert into position_profiles (team_id, position_group, attribute_key, importance) values ($1, 'CB', 'heading', 3)",
    [teamId],
  );

  // Matcher, Fys and Scouting.
  const matchId = await one("select id from season_matches where season_id = $1 limit 1", [seasonId]);
  const reportId = await one("insert into match_reports (match_id, opp_long_short) values ($1, 1) returning id", [matchId]);
  await db.query("insert into match_report_aspects (report_id, aspect, score) values ($1, 'build_up', 3)", [reportId]);
  await db.query("insert into match_report_players (report_id, player_id, started, minutes, rating) values ($1, $2, true, 90, 7)", [
    reportId,
    playerIds[0],
  ]);
  const sessionId = await one("insert into training_sessions (team_id, held_on) values ($1, '2026-09-15') returning id", [teamId]);
  await db.query("insert into training_absences (session_id, player_id) values ($1, $2)", [sessionId, playerIds[0]]);
  await db.query("insert into fitness_ratings (player_id, quality, rating) values ($1, 'speed', 7)", [playerIds[0]]);
  await db.query("insert into player_availability (player_id, status) values ($1, 'limited')", [playerIds[0]]);
  await db.query("insert into player_injuries (player_id, kind, type_key) values ($1, 'illness', 'cold')", [playerIds[0]]);
  const absenceId = (
    await db.query<{ id: string }>("insert into player_absences (player_id, reason) values ($1, 'vacation') returning id", [playerIds[0]])
  ).rows[0].id;
  await db.query("insert into player_absence_notes (absence_id, note) values ($1, 'Bröllop')", [absenceId]);
  const scoutedId = await one(
    "insert into scouted_players (team_id, full_name, position_group) values ($1, 'Extern Scoutad', 'CB') returning id",
    [teamId],
  );
  await db.query("insert into scout_reports (scouted_player_id, ratings, author_id) values ($1, '{\"heading\": 7}', $2)", [
    scoutedId,
    adminId,
  ]);
  await db.query("insert into squad_needs (team_id, year, position_group, wanted) values ($1, 2027, 'CB', 4)", [teamId]);
  const assignmentId = await one(
    "insert into scout_assignments (team_id, kind, title, receiver) values ($1, 'profile', 'Snabb ytterback', 'team') returning id",
    [teamId],
  );
  await db.query("insert into scout_assignment_people (assignment_id, user_id) values ($1, $2)", [assignmentId, adminId]);
  await db.query("insert into club_scout_areas (club_id, user_id, area) values ($1, $2, 'Norr')", [clubId, adminId]);
  const opponentReportId = await one(
    "insert into opponent_reports (id, team_id, opponent) values (gen_random_uuid(), $1, 'Påhittad IK') returning id",
    [teamId],
  );
  const submission = await db.query<{ id: string }>(
    "insert into scout_submissions (team_id, kind, title, message, sent_by) values ($1, 'analysis', 'Analys', 'Påhittad text', $2) returning id",
    [teamId, adminId],
  );
  const reply = await db.query<{ id: string }>(
    "insert into scout_submission_replies (submission_id, team_id, audience, message, sent_by) values ($1, $2, 'team', 'Tack', $3) returning id",
    [submission.rows[0].id, teamId, adminId],
  );
  await db.query("insert into scout_submission_reply_reads (reply_id, user_id) values ($1, $2)", [reply.rows[0].id, adminId]);
  await db.query(
    "insert into scout_submission_recipients (submission_id, staff_role_id, added_by) select $1, id, $2 from staff_roles where club_id = (select club_id from teams where id = $3) and area = 'sporting'",
    [submission.rows[0].id, adminId, teamId],
  );
  await db.query("insert into scout_submission_reads (submission_id, user_id) values ($1, $2)", [submission.rows[0].id, adminId]);
  await db.query(
    "insert into opponent_report_events (id, report_id, half, second, kind, tag, label) values (gen_random_uuid(), $1, 1, 60, 'team', 'long_balls', 'Långbollar')",
    [opponentReportId],
  );
  await db.query("insert into opponent_buttons (team_id, kind, label) values ($1, 'team', 'Kort hörna')", [teamId]);
  await db.query("insert into season_dates (season_id, kind, on_date) values ($1, 'league_start', '2027-04-01')", [seasonId]);
  await db.query("insert into training_periods (season_id, name, weekdays) values ($1, 'Hela året', '{2,4}')", [seasonId]);
  await db.query("insert into squad_decisions (season_id, player_id, status) values ($1, $2, 'staying')", [seasonId, playerIds[0]]);
  await db.query("insert into team_tactics (team_id, name, formation_in, formation_out) values ($1, 'Taktik 1', '4-3-3', '4-4-2')", [teamId]);
  await db.query("insert into training_plans (team_id, held_on) values ($1, '2026-09-16')", [teamId]);
  await db.query("insert into team_access (club_id, team_id, user_id, level) values ($1, $2, $3, 'member')", [
    clubId,
    teamId,
    leaderIds[0],
  ]);
  await db.query("insert into season_rosters (season_id, player_id) values ($1, $2)", [seasonId, playerIds[0]]);
  const boardMeetingId = (
    await db.query<{ id: string }>("insert into board_meetings (club_id, held_on) values ($1, '2026-12-10') returning id", [clubId])
  ).rows[0].id;
  await db.query("insert into board_agenda_items (meeting_id, title) values ($1, 'Ekonomi')", [boardMeetingId]);
  await db.query("insert into board_decisions (club_id, meeting_id, text) values ($1, $2, 'Budget')", [clubId, boardMeetingId]);
  await db.query("insert into board_calendar_items (club_id, title, month) values ($1, 'Årsmöte', 3)", [clubId]);
  const budgetLineId = (
    await db.query<{ id: string }>(
      "insert into board_budget_lines (club_id, year, kind, name, budget) values ($1, 2026, 'income', 'Sponsorer', 1000) returning id",
      [clubId],
    )
  ).rows[0].id;
  await db.query("insert into board_finance_entries (club_id, line_id, entry_date, amount, description) values ($1, $2, '2026-05-01', 500, 'Ny sponsor')", [
    clubId,
    budgetLineId,
  ]);
  await db.query("insert into board_budget_years (club_id, year, actual_through) values ($1, 2026, 11)", [clubId]);
  await db.query("insert into board_sponsors (club_id, name, yearly_amount) values ($1, 'Byggfirman', 25000)", [clubId]);
  await db.query(
    "insert into board_finance_plans (club_id, kind, line_name, description, every_unit, first_date, amount) values ($1, 'expense', 'Planhyra', 'Konstgräset', 'month', '2026-01-15', 2500)",
    [clubId],
  );
  await db.query("insert into board_years (club_id, year, reviewed) values ($1, 2026, true) on conflict do nothing", [clubId]);
  await db.query("insert into marketing_accounts (club_id, platform, handle) values ($1, 'instagram', 'klubben')", [clubId]);
  const marketingPostId = (
    await db.query<{ id: string }>("insert into marketing_posts (club_id, kind, caption) values ($1, 'image', 'Matchdag!') returning id", [clubId])
  ).rows[0].id;
  await db.query("insert into marketing_comments (club_id, post_id, author, body) values ($1, $2, 'anna', 'Vi kommer!')", [
    clubId,
    marketingPostId,
  ]);
  await db.query("insert into board_goal_reviews (club_id, year, text, next) values ($1, 2026, 'Topp 3', 'keep')", [clubId]);
  const staffId = (await db.query<{ id: string }>("insert into club_staff (club_id, name) values ($1, 'Kalle Materialare') returning id", [clubId]))
    .rows[0].id;
  await db.query("insert into club_staff_pay (staff_id, club_id, amount) values ($1, $2, 3000)", [staffId, clubId]);
  const unitId = (await db.query<{ id: string }>("insert into club_org_units (club_id, name) values ($1, 'Styrelse') returning id", [clubId])).rows[0].id;
  await db.query("insert into club_org_members (club_id, unit_id, staff_id) values ($1, $2, $3)", [clubId, unitId, staffId]);
  await db.query("insert into fogis_links (club_id, fogis_club_name) values ($1, 'Exempel IF')", [clubId]);
  await db.query(
    "insert into calendar_entries (club_id, team_id, kind, title, on_date, audience, created_by) values ($1, $2, 'note', 'Materialdag', '2027-04-10', 'team', $3)",
    [clubId, teamId, adminId],
  );
  await db.query("insert into home_layouts (user_id, club_id, area, slots) values ($1, $2, 'coaching', '[{\"card\":\"tactics\",\"size\":\"tall\"}]')", [
    leaderIds[0],
    clubId,
  ]);
  await db.query("insert into home_settings (user_id, club_id, dynamic) values ($1, $2, true)", [leaderIds[0], clubId]);
  await db.query("insert into menu_layouts (user_id, club_id, sections) values ($1, $2, '[{\"name\":\"\",\"items\":[\"home\"]}]')", [
    leaderIds[0],
    clubId,
  ]);
  await db.query("insert into notice_dismissals (user_id, club_id, notice_key, notice_count, notice_text) values ($1, $2, 'assess', 2, 'x')", [
    leaderIds[0],
    clubId,
  ]);
  const threadId = (
    await db.query<{ id: string }>("insert into message_threads (club_id, created_by) values ($1, $2) returning id", [clubId, adminId])
  ).rows[0].id;
  await db.query("insert into message_thread_members (thread_id, user_id) values ($1, $2), ($1, $3)", [threadId, adminId, leaderIds[0]]);
  const messageId = (
    await db.query<{ id: string }>("insert into messages (thread_id, author_id, body) values ($1, $2, 'Hej') returning id", [threadId, adminId])
  ).rows[0].id;
  await db.query(
    "insert into message_requests (id, message_id, thread_id, assignee_id, task, created_by) values (gen_random_uuid(), $1, $2, $3, 'Bedöm Adam', $4)",
    [messageId, threadId, leaderIds[0], adminId],
  );
  await db.query(
    `insert into message_snapshots (message_id, thread_id, attachment_key, data, created_by)
     values ($1, $2, 'match:00000000-0000-4000-8000-000000000000', '{"title":"Match"}', $3)`,
    [messageId, threadId, adminId],
  );
  await db.query(
    "insert into club_member_roles (club_id, user_id, staff_role_id) select $1, $2, id from staff_roles where club_id = $1 and key = 'marketing'",
    [clubId, leaderIds[0]],
  );
  await db.query("insert into league_tables (team_id, season_id, name, kind, source) values ($1, $2, 'Division 4', 'league', 'manual')", [
    teamId,
    seasonId,
  ]);

  return {
    clubId,
    teamId,
    seasonId,
    phaseId,
    playerIds,
    categoryId,
    subcategoryId,
    draftAssessmentId,
    submittedAssessmentId,
    areaId,
    draftEvaluationId,
    submittedEvaluationId,
  };
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  users.aAdmin = await createUser(db, "a-admin@example.test", "Admin A");
  users.aLeader = await createUser(db, "a-leader@example.test", "Ledare A");
  users.aLeader2 = await createUser(db, "a-leader2@example.test", "Ledare A2");
  users.bAdmin = await createUser(db, "b-admin@example.test", "Admin B");
  users.bLeader = await createUser(db, "b-leader@example.test", "Ledare B");
  users.outsider = await createUser(db, "outsider@example.test", "Utomstående");
  A = await createClub(users.aAdmin, [users.aLeader, users.aLeader2], "Klubb A");
  B = await createClub(users.bAdmin, [users.bLeader], "Klubb B");
});

afterAll(async () => {
  await drop?.();
});

// For each table: how to count the rows that belong to a given club.
// Child tables of assessments are matched on the club's assessment ids.
const clubRowCounters: Record<string, (c: Club) => [string, unknown[]]> = {
  clubs: (c) => ["select count(*) from clubs where id = $1", [c.clubId]],
  club_members: (c) => ["select count(*) from club_members where club_id = $1", [c.clubId]],
  invites: (c) => ["select count(*) from invites where club_id = $1", [c.clubId]],
  teams: (c) => ["select count(*) from teams where club_id = $1", [c.clubId]],
  seasons: (c) => ["select count(*) from seasons where team_id = $1", [c.teamId]],
  season_phases: (c) => ["select count(*) from season_phases where season_id = $1", [c.seasonId]],
  players: (c) => ["select count(*) from players where team_id = $1", [c.teamId]],
  player_season_stats: (c) => ["select count(*) from player_season_stats where season_id = $1", [c.seasonId]],
  categories: (c) => ["select count(*) from categories where team_id = $1", [c.teamId]],
  subcategories: (c) => ["select count(*) from subcategories where category_id = $1", [c.categoryId]],
  position_targets: (c) => ["select count(*) from position_targets where team_id = $1", [c.teamId]],
  club_identity: (c) => ["select count(*) from club_identity where club_id = $1", [c.clubId]],
  ui_text_overrides: (c) => ["select count(*) from ui_text_overrides where club_id = $1", [c.clubId]],
  assessments: (c) => ["select count(*) from assessments where season_id = $1", [c.seasonId]],
  assessment_scores: (c) => [
    "select count(*) from assessment_scores where assessment_id = any($1)",
    [[c.draftAssessmentId, c.submittedAssessmentId]],
  ],
  assessment_attribute_scores: (c) => [
    "select count(*) from assessment_attribute_scores where assessment_id = any($1)",
    [[c.draftAssessmentId, c.submittedAssessmentId]],
  ],
  assessment_positions: (c) => [
    "select count(*) from assessment_positions where assessment_id = any($1)",
    [[c.draftAssessmentId, c.submittedAssessmentId]],
  ],
  assessment_attendance: (c) => [
    "select count(*) from assessment_attendance where assessment_id = any($1)",
    [[c.draftAssessmentId, c.submittedAssessmentId]],
  ],
  evaluation_areas: (c) => ["select count(*) from evaluation_areas where team_id = $1", [c.teamId]],
  season_evaluations: (c) => ["select count(*) from season_evaluations where season_id = $1", [c.seasonId]],
  season_evaluation_ratings: (c) => [
    "select count(*) from season_evaluation_ratings where evaluation_id = any($1)",
    [[c.draftEvaluationId, c.submittedEvaluationId]],
  ],
  season_reviews: (c) => ["select count(*) from season_reviews where season_id = $1", [c.seasonId]],
  season_matches: (c) => ["select count(*) from season_matches where season_id = $1", [c.seasonId]],
  season_plans: (c) => ["select count(*) from season_plans where season_id = $1", [c.seasonId]],
  plan_priorities: (c) => ["select count(*) from plan_priorities where season_id = $1", [c.seasonId]],
  squad_plan_positions: (c) => ["select count(*) from squad_plan_positions where season_id = $1", [c.seasonId]],
  squad_plan_players: (c) => ["select count(*) from squad_plan_players where season_id = $1", [c.seasonId]],
  recruitment_targets: (c) => ["select count(*) from recruitment_targets where season_id = $1", [c.seasonId]],
  staff_roles: (c) => ["select count(*) from staff_roles where club_id = $1", [c.clubId]],
  visibility_rules: (c) => ["select count(*) from visibility_rules where club_id = $1", [c.clubId]],
  visibility_parts: (c) => ["select count(*) from visibility_parts where club_id = $1", [c.clubId]],
  playing_idea_answers: (c) => ["select count(*) from playing_idea_answers where team_id = $1", [c.teamId]],
  playing_idea_notes: (c) => ["select count(*) from playing_idea_notes where team_id = $1", [c.teamId]],
  position_profiles: (c) => ["select count(*) from position_profiles where team_id = $1", [c.teamId]],
  match_reports: (c) => [
    "select count(*) from match_reports r join season_matches m on m.id = r.match_id where m.season_id = $1",
    [c.seasonId],
  ],
  match_report_aspects: (c) => [
    "select count(*) from match_report_aspects a join match_reports r on r.id = a.report_id join season_matches m on m.id = r.match_id where m.season_id = $1",
    [c.seasonId],
  ],
  match_report_players: (c) => ["select count(*) from match_report_players where player_id = any($1)", [c.playerIds]],
  training_sessions: (c) => ["select count(*) from training_sessions where team_id = $1", [c.teamId]],
  training_absences: (c) => ["select count(*) from training_absences where player_id = any($1)", [c.playerIds]],
  fitness_ratings: (c) => ["select count(*) from fitness_ratings where player_id = any($1)", [c.playerIds]],
  player_availability: (c) => ["select count(*) from player_availability where player_id = any($1)", [c.playerIds]],
  player_availability_log: (c) => ["select count(*) from player_availability_log where player_id = any($1)", [c.playerIds]],
  player_injuries: (c) => ["select count(*) from player_injuries where player_id = any($1)", [c.playerIds]],
  player_absences: (c) => ["select count(*) from player_absences where player_id = any($1)", [c.playerIds]],
  player_absence_notes: (c) => [
    "select count(*) from player_absence_notes n join player_absences a on a.id = n.absence_id where a.player_id = any($1)",
    [c.playerIds],
  ],
  scouted_players: (c) => ["select count(*) from scouted_players where team_id = $1", [c.teamId]],
  scout_reports: (c) => [
    "select count(*) from scout_reports r join scouted_players p on p.id = r.scouted_player_id where p.team_id = $1",
    [c.teamId],
  ],
  squad_needs: (c) => ["select count(*) from squad_needs where team_id = $1", [c.teamId]],
  opponent_reports: (c) => ["select count(*) from opponent_reports where team_id = $1", [c.teamId]],
  opponent_report_events: (c) => [
    "select count(*) from opponent_report_events e join opponent_reports r on r.id = e.report_id where r.team_id = $1",
    [c.teamId],
  ],
  opponent_buttons: (c) => ["select count(*) from opponent_buttons where team_id = $1", [c.teamId]],
  season_dates: (c) => ["select count(*) from season_dates where season_id = $1", [c.seasonId]],
  training_periods: (c) => ["select count(*) from training_periods where season_id = $1", [c.seasonId]],
  club_permissions: (c) => ["select count(*) from club_permissions where club_id = $1", [c.clubId]],
  squad_decisions: (c) => ["select count(*) from squad_decisions where season_id = $1", [c.seasonId]],
  team_tactics: (c) => ["select count(*) from team_tactics where team_id = $1", [c.teamId]],
  training_plans: (c) => ["select count(*) from training_plans where team_id = $1", [c.teamId]],
  team_access: (c) => ["select count(*) from team_access where club_id = $1", [c.clubId]],
  board_meetings: (c) => ["select count(*) from board_meetings where club_id = $1", [c.clubId]],
  board_agenda_items: (c) => [
    "select count(*) from board_agenda_items i join board_meetings m on m.id = i.meeting_id where m.club_id = $1",
    [c.clubId],
  ],
  board_decisions: (c) => ["select count(*) from board_decisions where club_id = $1", [c.clubId]],
  board_calendar_items: (c) => ["select count(*) from board_calendar_items where club_id = $1", [c.clubId]],
  board_budget_lines: (c) => ["select count(*) from board_budget_lines where club_id = $1", [c.clubId]],
  board_budget_years: (c) => ["select count(*) from board_budget_years where club_id = $1", [c.clubId]],
  board_finance_entries: (c) => ["select count(*) from board_finance_entries where club_id = $1", [c.clubId]],
  board_sponsors: (c) => ["select count(*) from board_sponsors where club_id = $1", [c.clubId]],
  board_finance_plans: (c) => ["select count(*) from board_finance_plans where club_id = $1", [c.clubId]],
  board_years: (c) => ["select count(*) from board_years where club_id = $1", [c.clubId]],
  board_goal_reviews: (c) => ["select count(*) from board_goal_reviews where club_id = $1", [c.clubId]],
  club_staff: (c) => ["select count(*) from club_staff where club_id = $1", [c.clubId]],
  club_staff_pay: (c) => ["select count(*) from club_staff_pay where club_id = $1", [c.clubId]],
  club_org_units: (c) => ["select count(*) from club_org_units where club_id = $1", [c.clubId]],
  club_org_members: (c) => ["select count(*) from club_org_members where club_id = $1", [c.clubId]],
  scout_assignments: (c) => ["select count(*) from scout_assignments where team_id = $1", [c.teamId]],
  scout_assignment_people: (c) => [
    "select count(*) from scout_assignment_people x join scout_assignments a on a.id = x.assignment_id where a.team_id = $1",
    [c.teamId],
  ],
  club_scout_areas: (c) => ["select count(*) from club_scout_areas where club_id = $1", [c.clubId]],
  scout_submissions: (c) => ["select count(*) from scout_submissions where team_id = $1", [c.teamId]],
  scout_submission_recipients: (c) => [
    "select count(*) from scout_submission_recipients where submission_id in (select id from scout_submissions where team_id = $1)",
    [c.teamId],
  ],
  scout_submission_reads: (c) => [
    "select count(*) from scout_submission_reads where submission_id in (select id from scout_submissions where team_id = $1)",
    [c.teamId],
  ],
  scout_submission_replies: (c) => ["select count(*) from scout_submission_replies where team_id = $1", [c.teamId]],
  scout_submission_reply_reads: (c) => [
    "select count(*) from scout_submission_reply_reads where reply_id in (select id from scout_submission_replies where team_id = $1)",
    [c.teamId],
  ],
  club_member_roles: (c) => ["select count(*) from club_member_roles where club_id = $1", [c.clubId]],
  season_rosters: (c) => ["select count(*) from season_rosters where season_id = $1", [c.seasonId]],
  fogis_links: (c) => ["select count(*) from fogis_links where club_id = $1", [c.clubId]],
  home_layouts: (c) => ["select count(*) from home_layouts where club_id = $1", [c.clubId]],
  home_settings: (c) => ["select count(*) from home_settings where club_id = $1", [c.clubId]],
  menu_layouts: (c) => ["select count(*) from menu_layouts where club_id = $1", [c.clubId]],
  notice_dismissals: (c) => ["select count(*) from notice_dismissals where club_id = $1", [c.clubId]],
  calendar_entries: (c) => ["select count(*) from calendar_entries where club_id = $1", [c.clubId]],
  league_tables: (c) => ["select count(*) from league_tables where season_id = $1", [c.seasonId]],
  marketing_accounts: (c) => ["select count(*) from marketing_accounts where club_id = $1", [c.clubId]],
  marketing_posts: (c) => ["select count(*) from marketing_posts where club_id = $1", [c.clubId]],
  marketing_comments: (c) => ["select count(*) from marketing_comments where club_id = $1", [c.clubId]],
  message_threads: (c) => ["select count(*) from message_threads where club_id = $1", [c.clubId]],
  message_thread_members: (c) => [
    "select count(*) from message_thread_members where thread_id in (select id from message_threads where club_id = $1)",
    [c.clubId],
  ],
  messages: (c) => ["select count(*) from messages where thread_id in (select id from message_threads where club_id = $1)", [c.clubId]],
  message_snapshots: (c) => ["select count(*) from message_snapshots where thread_id in (select id from message_threads where club_id = $1)", [c.clubId]],
  message_requests: (c) => ["select count(*) from message_requests where thread_id in (select id from message_threads where club_id = $1)", [c.clubId]],
};

async function countAs(userId: string | null, table: string, club: Club) {
  const [sql, params] = clubRowCounters[table](club);
  if (userId === "superuser") {
    return Number((await db.query(sql, params)).rows[0].count);
  }
  return asUser(db, userId, async (q) => Number((await q(sql, params)).rows[0].count));
}

describe("club isolation", () => {
  const tables = Object.keys(clubRowCounters);

  it("covers every table in the public schema", async () => {
    const { rows } = await db.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' and tablename <> 'profiles'" +
        // Platform-wide, not club data: covered by club-signup.test.ts, error-reports.test.ts
        // and platform-admin.test.ts (which also covers the support visits and usage counts);
        // Regia's conversations with one person are covered by support-conversations.test.ts.
        " and tablename not in ('platform_settings', 'platform_admins', 'contact_requests', 'error_reports'," +
        " 'platform_audit_log', 'platform_club_invites', 'club_support_visits', 'site_salts', 'site_views'," +
        " 'site_events', 'app_views', 'info_opens', 'support_conversations', 'support_messages')",
    );
    expect(rows.map((r) => r.tablename).sort()).toEqual([...tables].sort());
  });

  it("has RLS enabled on every public table", async () => {
    const { rows } = await db.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
    );
    expect(rows).toEqual([]);
  });

  it.each(tables)("%s: club B's rows exist but are invisible to club A's users", async (table) => {
    expect(await countAs("superuser", table, B)).toBeGreaterThan(0);
    for (const userId of [users.aAdmin, users.aLeader, users.outsider]) {
      expect(await countAs(userId, table, B)).toBe(0);
    }
  });

  it.each(tables)("%s: club A's rows are invisible to club B's users", async (table) => {
    expect(await countAs("superuser", table, A)).toBeGreaterThan(0);
    for (const userId of [users.bAdmin, users.bLeader]) {
      expect(await countAs(userId, table, A)).toBe(0);
    }
  });

  it("members see their own club's squad", async () => {
    expect(await countAs(users.aLeader, "players", A)).toBe(2);
    expect(await countAs(users.bLeader, "players", B)).toBe(2);
  });

  it("anonymous visitors cannot read anything", async () => {
    for (const table of tables) {
      await expect(asUser(db, null, (q) => q(`select * from ${table}`))).rejects.toThrow(/permission denied/);
    }
  });

  it("profiles are visible only to people who share a club", async () => {
    const visible = await asUser(db, users.aLeader, async (q) =>
      (await q<{ id: string }>("select id from profiles")).rows.map((r) => r.id).sort(),
    );
    expect(visible).toEqual([users.aAdmin, users.aLeader, users.aLeader2].sort());
  });
});

describe("cross-club writes", () => {
  it("an admin of A cannot add players to B's team", async () => {
    await expect(
      asUser(db, users.aAdmin, (q) =>
        q("insert into players (team_id, full_name) values ($1, 'Inkräktare')", [B.teamId]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("an admin of A cannot change or delete B's data", async () => {
    const result = await asUser(db, users.aAdmin, async (q) => ({
      club: (await q("update clubs set name = 'Kapad' where id = $1", [B.clubId])).rowCount,
      players: (await q("delete from players where team_id = $1", [B.teamId])).rowCount,
      assessments: (await q("delete from assessments where season_id = $1", [B.seasonId])).rowCount,
    }));
    expect(result).toEqual({ club: 0, players: 0, assessments: 0 });
  });

  it("an admin of A cannot add themselves to B", async () => {
    await expect(
      asUser(db, users.aAdmin, (q) =>
        q("insert into club_members (club_id, user_id, role) values ($1, $2, 'admin')", [B.clubId, users.aAdmin]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a leader of A cannot assess B's players", async () => {
    await expect(
      asUser(db, users.aLeader, (q) =>
        q("insert into assessments (season_id, player_id, leader_id) values ($1, $2, $3)", [
          B.seasonId,
          B.playerIds[1],
          users.aLeader,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a leader of A cannot score an assessment with B's categories", async () => {
    await expect(
      asUser(db, users.aAdmin, (q) =>
        q("insert into assessment_scores (assessment_id, category_id, score) values ($1, $2, 5)", [
          A.submittedAssessmentId,
          B.categoryId,
        ]),
      ),
    ).rejects.toThrow(/Category does not belong/);
  });
});

describe("admin and leader roles", () => {
  it("leaders cannot manage the squad, settings or invites", async () => {
    const q = (sql: string, params: unknown[]) => asUser(db, users.aLeader, (run) => run(sql, params));
    await expect(q("insert into players (team_id, full_name) values ($1, 'Ny')", [A.teamId])).rejects.toThrow(
      /row-level security/,
    );
    await expect(
      q("insert into invites (club_id, role) values ($1, 'admin')", [A.clubId]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      q("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [A.clubId, users.outsider]),
    ).rejects.toThrow(/row-level security/);

    const changed = await asUser(db, users.aLeader, async (run) => ({
      club: (await run("update clubs set name = 'X' where id = $1", [A.clubId])).rowCount,
      identity: (await run("update club_identity set is_applied = true where club_id = $1", [A.clubId])).rowCount,
      role: (
        await run("update club_members set role = 'admin' where club_id = $1 and user_id = $2", [
          A.clubId,
          users.aLeader,
        ])
      ).rowCount,
      invites: (await run("select * from invites where club_id = $1", [A.clubId])).rowCount,
    }));
    expect(changed).toEqual({ club: 0, identity: 0, role: 0, invites: 0 });
    // Categories: members start as head coach, who sets how players are
    // assessed (tests/db/assessment-setup.test.ts).
  });

  it("admins can manage the squad, settings and invites", async () => {
    const result = await asUser(db, users.aAdmin, async (q) => ({
      player: (await q("insert into players (team_id, full_name) values ($1, 'Ny Spelare')", [A.teamId])).rowCount,
      category: (await q("update categories set is_active = false where id = $1", [A.categoryId])).rowCount,
      invite: (await q("insert into invites (club_id, role) values ($1, 'leader')", [A.clubId])).rowCount,
      promote: (
        await q("update club_members set role = 'admin' where club_id = $1 and user_id = $2", [
          A.clubId,
          users.aLeader2,
        ])
      ).rowCount,
    }));
    expect(result).toEqual({ player: 1, category: 1, invite: 1, promote: 1 });
  });

  it("the last admin cannot be removed or demoted", async () => {
    await expect(
      asUser(db, users.aAdmin, (q) =>
        q("update club_members set role = 'leader' where club_id = $1 and user_id = $2", [A.clubId, users.aAdmin]),
      ),
    ).rejects.toThrow(/at least one admin/);
    await expect(
      asUser(db, users.aAdmin, (q) =>
        q("delete from club_members where club_id = $1 and user_id = $2", [A.clubId, users.aAdmin]),
      ),
    ).rejects.toThrow(/at least one admin/);
  });

  it("a leader can leave a club", async () => {
    const removed = await asUser(db, users.aLeader2, async (q) => {
      const { rowCount } = await q("delete from club_members where club_id = $1 and user_id = $2", [
        A.clubId,
        users.aLeader2,
      ]);
      const visible = (await q("select * from players where team_id = $1", [A.teamId])).rowCount;
      return { rowCount, visible };
    });
    expect(removed).toEqual({ rowCount: 1, visible: 0 });
  });
});

describe("club creation", () => {
  it("any signed-in user can create a club and becomes its admin", async () => {
    const role = await asUser(db, users.outsider, async (q) => {
      const { rows } = await q<{ id: string }>(
        "insert into clubs (name, slug, created_by) values ('Ny Klubb', 'ny-klubb', $1) returning id",
        [users.outsider],
      );
      return (
        await q<{ role: string }>("select role from club_members where club_id = $1 and user_id = $2", [
          rows[0].id,
          users.outsider,
        ])
      ).rows[0]?.role;
    });
    expect(role).toBe("admin");
  });

  it("created_by cannot be spoofed", async () => {
    await expect(
      asUser(db, users.outsider, (q) =>
        q("insert into clubs (name, slug, created_by) values ('Fejk', 'fejk', $1)", [users.aAdmin]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("an admin can delete their whole club", async () => {
    const deleted = await asUser(db, users.bAdmin, async (q) => {
      const { rowCount } = await q("delete from clubs where id = $1", [B.clubId]);
      return rowCount;
    });
    expect(deleted).toBe(1);
  });

  it("anonymous visitors cannot create clubs", async () => {
    await expect(
      asUser(db, null, (q) => q("insert into clubs (name, slug) values ('Anon', 'anon')")),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("assessments", () => {
  const readAssessment = (userId: string, id: string) =>
    asUser(db, userId, async (q) => ({
      assessment: (await q("select * from assessments where id = $1", [id])).rowCount,
      scores: (await q("select * from assessment_scores where assessment_id = $1", [id])).rowCount,
      positions: (await q("select * from assessment_positions where assessment_id = $1", [id])).rowCount,
      attendance: (await q("select * from assessment_attendance where assessment_id = $1", [id])).rowCount,
    }));
  const none = { assessment: 0, scores: 0, positions: 0, attendance: 0 };
  const all = { assessment: 1, scores: 1, positions: 1, attendance: 1 };

  it("a draft is visible only to its author, not even to admins", async () => {
    expect(await readAssessment(users.aLeader, A.draftAssessmentId)).toEqual(all);
    expect(await readAssessment(users.aAdmin, A.draftAssessmentId)).toEqual(none);
    expect(await readAssessment(users.aLeader2, A.draftAssessmentId)).toEqual(none);
  });

  it("a submitted assessment is visible to every member of the club", async () => {
    expect(await readAssessment(users.aLeader, A.submittedAssessmentId)).toEqual(all);
    expect(await readAssessment(users.bAdmin, A.submittedAssessmentId)).toEqual(none);
  });

  it("leaders cannot assess on someone else's behalf", async () => {
    await expect(
      asUser(db, users.aLeader, (q) =>
        q("insert into assessments (season_id, player_id, leader_id) values ($1, $2, $3)", [
          A.seasonId,
          A.playerIds[1],
          users.aAdmin,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("leaders cannot change another leader's assessment or its scores", async () => {
    const changed = await asUser(db, users.aLeader, async (q) => ({
      assessment: (await q("update assessments set comment = 'ändrad' where id = $1", [A.submittedAssessmentId]))
        .rowCount,
      scores: (await q("update assessment_scores set score = 1 where assessment_id = $1", [A.submittedAssessmentId]))
        .rowCount,
      deleted: (await q("delete from assessment_positions where assessment_id = $1", [A.submittedAssessmentId]))
        .rowCount,
    }));
    expect(changed).toEqual({ assessment: 0, scores: 0, deleted: 0 });

    await expect(
      asUser(db, users.aLeader, (q) =>
        q("insert into assessment_positions (assessment_id, position_code, level) values ($1, 'A', 1)", [
          A.submittedAssessmentId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("a leader can write and submit their own assessment", async () => {
    const result = await asUser(db, users.aLeader, async (q) => {
      const { rows } = await q<{ id: string }>(
        "insert into assessments (season_id, player_id) values ($1, $2) returning id",
        [A.seasonId, A.playerIds[1]],
      );
      const id = rows[0].id;
      await q("insert into assessment_scores (assessment_id, category_id, score) values ($1, $2, 8)", [
        id,
        A.categoryId,
      ]);
      await q("insert into assessment_attendance (assessment_id, phase_id, value) values ($1, $2, 95)", [
        id,
        A.phaseId,
      ]);
      const submitted = await q<{ submitted_at: Date | null }>(
        "update assessments set status = 'submitted' where id = $1 returning submitted_at",
        [id],
      );
      return submitted.rows[0].submitted_at;
    });
    expect(result).toBeInstanceOf(Date);
  });

  it("a leader can submit only one assessment per player and season", async () => {
    await expect(
      asUser(db, users.aAdmin, (q) =>
        q("insert into assessments (season_id, player_id) values ($1, $2)", [A.seasonId, A.playerIds[0]]),
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it("the author, player and season of an assessment cannot be changed", async () => {
    await expect(
      asUser(db, users.aLeader, (q) =>
        q("update assessments set player_id = $2 where id = $1", [A.draftAssessmentId, A.playerIds[1]]),
      ),
    ).rejects.toThrow(/cannot change/);
  });

  it("scores must be between 1 and 10", async () => {
    await expect(
      asUser(db, users.aLeader, (q) =>
        q("update assessment_scores set score = 11 where assessment_id = $1", [A.draftAssessmentId]),
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it("admins can delete assessments in their club", async () => {
    const deleted = await asUser(db, users.aAdmin, async (q) =>
      (await q("delete from assessments where id = $1", [A.submittedAssessmentId])).rowCount,
    );
    expect(deleted).toBe(1);
  });
});

describe("invites", () => {
  async function makeInvite(fields: { email?: string; role?: string; expiresAt?: string }) {
    const { rows } = await db.query<{ token: string }>(
      `insert into invites (club_id, email, role, expires_at)
       values ($1, $2, coalesce($3, 'leader'), coalesce($4::timestamptz, now() + interval '7 days'))
       returning token`,
      [A.clubId, fields.email ?? null, fields.role ?? null, fields.expiresAt ?? null],
    );
    return rows[0].token;
  }

  const accept = (userId: string, token: string) =>
    asUser(db, userId, async (q) => {
      await q("select accept_invite($1)", [token]);
      return (
        await q<{ role: string }>("select role from club_members where club_id = $1 and user_id = $2", [
          A.clubId,
          userId,
        ])
      ).rows[0]?.role;
    });

  it("a link invite makes the user a leader", async () => {
    const token = await makeInvite({});
    expect(await accept(users.outsider, token)).toBe("leader");
  });

  it("an email invite only works for that email address", async () => {
    const token = await makeInvite({ email: "Outsider@Example.test" });
    await expect(accept(users.bLeader, token)).rejects.toThrow(/another email/);
    expect(await accept(users.outsider, token)).toBe("leader");
  });

  it("an expired invite is rejected", async () => {
    const token = await makeInvite({ expiresAt: new Date(Date.now() - 1000).toISOString() });
    await expect(accept(users.outsider, token)).rejects.toThrow(/expired/);
  });

  it("an unknown token is rejected", async () => {
    await expect(accept(users.outsider, "nope")).rejects.toThrow(/not found/);
  });

  it("an invite never downgrades an admin", async () => {
    const token = await makeInvite({});
    expect(await accept(users.aAdmin, token)).toBe("admin");
  });

  it("anonymous visitors cannot accept invites", async () => {
    const token = await makeInvite({});
    await expect(asUser(db, null, (q) => q("select accept_invite($1)", [token]))).rejects.toThrow(
      /permission denied/,
    );
  });
});
