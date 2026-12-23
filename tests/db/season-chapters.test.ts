import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Every season is its own chapter: starting the next season closes the
// current one, carries players, scouting and tactics over, and deletes nothing.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let season2026: string;
const players = {} as Record<"stays" | "leaves", string>;
let scoutKeep: string;
let scoutRemove: string;

const u = {} as Record<"admin" | "coach" | "director", string>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.director = await createUser(db, "director@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.director]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = 'head_coach') where user_id = $2`,
    [clubId, u.coach],
  );
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = 'sporting_director') where user_id = $2`,
    [clubId, u.director],
  );
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  season2026 = (await db.query<{ id: string }>("insert into seasons (team_id, label) values ($1, '2026') returning id", [teamId])).rows[0].id;
  players.stays = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Stannar') returning id", [teamId])).rows[0].id;
  players.leaves = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Slutar') returning id", [teamId])).rows[0].id;
  await db.query(
    `insert into season_dates (season_id, kind, on_date, exact) values ($1, 'preseason_start', '2026-01-12', true), ($1, 'league_start', '2026-04-01', false), ($1, 'cup_match', '2026-02-14', true)`,
    [season2026],
  );
  await db.query(
    `insert into training_periods (season_id, name, from_month, to_month, weekdays) values ($1, 'Försäsong', '2026-01-01', '2026-03-01', '{1,2,4}')`,
    [season2026],
  );
  scoutKeep = (await db.query<{ id: string }>("insert into scouted_players (team_id, full_name, position_group) values ($1, 'Behåll', 'CM') returning id", [teamId])).rows[0].id;
  scoutRemove = (await db.query<{ id: string }>("insert into scouted_players (team_id, full_name, position_group) values ($1, 'Ta bort', 'W') returning id", [teamId])).rows[0].id;
  await db.query(
    `insert into team_tactics (team_id, name, formation_in, formation_out, lineup, bench) values ($1, 'Grund', '4-4-2', '4-4-2', $2::jsonb, $3::jsonb)`,
    [teamId, JSON.stringify({ gk: players.stays, st: players.leaves }), JSON.stringify([players.leaves, players.stays])],
  );
  await db.query("insert into assessments (season_id, player_id, leader_id, status) values ($1, $2, $3, 'submitted')", [
    season2026,
    players.stays,
    u.coach,
  ]);
});

afterAll(async () => {
  await drop?.();
});

describe("season dates", () => {
  it("existing year seasons are calendar years", async () => {
    const { rows } = await db.query("select starts_on::text, ends_on::text from seasons where id = $1", [season2026]);
    expect(rows[0]).toEqual({ starts_on: "2026-01-01", ends_on: "2026-12-31" });
  });
  it("renaming a season gives it the dates of its new name, unless the dates change too", async () => {
    const team = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'U19') returning id", [clubId])).rows[0].id;
    const id = (await db.query<{ id: string }>("insert into seasons (team_id, label) values ($1, '2026') returning id", [team])).rows[0].id;
    await db.query("update seasons set label = '2027' where id = $1", [id]);
    let { rows } = await db.query("select starts_on::text, ends_on::text from seasons where id = $1", [id]);
    expect(rows[0]).toEqual({ starts_on: "2027-01-01", ends_on: "2027-12-31" });
    await db.query("update seasons set label = 'Vår', starts_on = '2027-03-01', ends_on = '2027-10-31' where id = $1", [id]);
    ({ rows } = await db.query("select starts_on::text, ends_on::text from seasons where id = $1", [id]));
    expect(rows[0]).toEqual({ starts_on: "2027-03-01", ends_on: "2027-10-31" });
    await db.query("delete from teams where id = $1", [team]);
  });
});

describe("starting the next season", () => {
  it("a coach without the permission cannot start it, nor anyone before the season is over automatically", async () => {
    await expect(asUser(db, u.coach, (q) => q("select start_new_season($1)", [teamId]))).rejects.toThrow(/Not allowed/);
    // 2026 is over by the test date only if today is past 2026-12-31.
    const over = (await db.query("select current_date > '2026-12-31'::date as over")).rows[0].over as boolean;
    if (!over) {
      await expect(asUser(db, u.coach, (q) => q("select start_new_season($1, '{}', '{}', true)", [teamId]))).rejects.toThrow(
        /Season not over/,
      );
    }
  });

  it("the admin starts 2027: 2026 closes, players and scouting carry over, nothing is deleted", async () => {
    const newId = await asUser(
      db,
      u.admin,
      async (q) =>
        (await q<{ id: string }>("select start_new_season($1, $2::uuid[], $3::uuid[]) as id", [teamId, [players.leaves], [scoutRemove]])).rows[0].id,
      { commit: true },
    );
    const seasons = await db.query("select id, label, is_active, closed_at is not null as closed, starts_on::text from seasons order by label");
    expect(seasons.rows.map(({ label, is_active, closed, starts_on }) => ({ label, is_active, closed, starts_on }))).toEqual([
      { label: "2026", is_active: false, closed: true, starts_on: "2026-01-01" },
      { label: "2027", is_active: true, closed: false, starts_on: "2027-01-01" },
    ]);
    expect(seasons.rows[1].id).toBe(newId);

    const roster = await db.query("select player_id, left_after from season_rosters where season_id = $1 order by left_after", [season2026]);
    expect(roster.rows).toEqual([
      { player_id: players.stays, left_after: false },
      { player_id: players.leaves, left_after: true },
    ]);
    const active = await db.query("select full_name, is_active from players order by full_name");
    expect(active.rows).toEqual([
      { full_name: "Slutar", is_active: false },
      { full_name: "Stannar", is_active: true },
    ]);
    expect((await db.query("select id from scouted_players")).rows.map((r) => r.id)).toEqual([scoutKeep]);
    expect((await db.query("select count(*)::int as n from assessments where season_id = $1", [season2026])).rows[0].n).toBe(1);

    const tactic = (await db.query("select lineup, bench from team_tactics")).rows[0];
    expect(tactic.lineup).toEqual({ gk: players.stays });
    expect(tactic.bench).toEqual([players.stays]);

    const dates = await db.query("select kind, on_date::text, exact from season_dates where season_id = $1 order by on_date", [newId]);
    expect(dates.rows).toEqual([
      { kind: "preseason_start", on_date: "2027-01-01", exact: false },
      { kind: "league_start", on_date: "2027-04-01", exact: false },
    ]);
    const periods = await db.query("select name, from_month::text, weekdays from training_periods where season_id = $1", [newId]);
    expect(periods.rows).toEqual([{ name: "Försäsong", from_month: "2027-01-01", weekdays: [1, 2, 4] }]);
  });

  it("a closed season's assessments and squad confirmation are read-only, its evaluation is not", async () => {
    await expect(
      db.query("insert into assessments (season_id, player_id, leader_id, status) values ($1, $2, $3, 'draft')", [season2026, players.stays, u.director]),
    ).rejects.toThrow(/Season is closed/);
    await expect(db.query("delete from assessments where season_id = $1", [season2026])).rejects.toThrow(/Season is closed/);
    await expect(
      db.query("insert into squad_decisions (season_id, player_id, status) values ($1, $2, 'staying')", [season2026, players.stays]),
    ).rejects.toThrow(/Season is closed/);
    await db.query("insert into season_reviews (season_id, final_position) values ($1, 3)", [season2026]);
  });

  it("members read the roster; the admin can give the permission to start seasons", async () => {
    expect((await asUser(db, u.coach, (q) => q("select * from season_rosters"))).rows).toHaveLength(2);
    await asUser(
      db,
      u.admin,
      (q) =>
        q(
          "insert into club_permissions (club_id, permission, staff_role_id) select $1, 'start_season', id from staff_roles where club_id = $1 and key = 'sporting_director'",
          [clubId],
        ),
      { commit: true },
    );
    const label = await asUser(db, u.director, async (q) => {
      await q("select start_new_season($1)", [teamId]);
      return (await q("select label from seasons where is_active")).rows[0].label;
    });
    expect(label).toBe("2028");
  });

  it("an autumn-to-spring club names the next season 2027/28 and reuses a planned season", async () => {
    await db.query("update clubs set season_format = 'split', season_start_month = 7 where id = $1", [clubId]);
    const planned = (await db.query<{ id: string; starts_on: string }>(
      "insert into seasons (team_id, label, is_active) values ($1, '2028/29', false) returning id, starts_on::text",
      [teamId],
    )).rows[0];
    expect(planned.starts_on).toBe("2028-07-01");
    await asUser(db, u.admin, async (q) => {
      await q("select start_new_season($1)", [teamId]);
      const { rows } = await q("select label, starts_on::text, ends_on::text from seasons where is_active");
      // 2027 ends 2027-12-31, so the next split season starts July 2028.
      expect(rows[0]).toEqual({ label: "2028/29", starts_on: "2028-07-01", ends_on: "2029-06-30" });
      expect((await q("select id from seasons where is_active")).rows[0].id).toBe(planned.id);
    });
  });
});
