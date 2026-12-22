import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Säsongens upplägg, träningsschema and the squad confirmed before the league starts.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let seasonId: string;
let playerId: string;
let otherPlayerId: string;

const u = {} as Record<"admin" | "coach" | "assistant" | "fitness" | "outsider", string>;

async function setRole(userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubId, userId, key],
  );
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.assistant = await createUser(db, "assistant@example.test");
  u.fitness = await createUser(db, "fit@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.assistant, u.fitness]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.coach, "head_coach");
  await setRole(u.assistant, "assistant_coach");
  await setRole(u.fitness, "fitness_coach");
  const teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  seasonId = (await db.query<{ id: string }>("insert into seasons (team_id, label) values ($1, '2026') returning id", [teamId])).rows[0].id;
  playerId = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Spelare Ett') returning id", [teamId])).rows[0].id;
  const otherTeam = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Dam') returning id", [clubId])).rows[0].id;
  otherPlayerId = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Annan') returning id", [otherTeam])).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const calendar = [
  JSON.stringify([
    { kind: "preseason_start", on_date: "2027-01-01", exact: false },
    { kind: "cup_match", on_date: "2027-02-14", exact: true, note: "Mot Norrby" },
    { kind: "league_start", on_date: "2027-04-11", exact: true },
  ]),
  JSON.stringify([
    { name: "Försäsong", from_month: "2027-01-01", to_month: "2027-03-01", weekdays: [1, 2, 4, 5] },
    { name: "Säsong", from_month: "2027-04-01", to_month: "2027-10-01", weekdays: [2, 4], per_week: null },
  ]),
];

describe("season calendar", () => {
  it("the admin saves dates and training periods, and saving again replaces them", async () => {
    await asUser(
      db,
      u.admin,
      async (q) => {
        await q("select save_season_calendar($1, '2027', true, 14::smallint, $2::jsonb, $3::jsonb)", [seasonId, ...calendar]);
        await q("select save_season_calendar($1, '2027', true, 14::smallint, $2::jsonb, $3::jsonb)", [seasonId, ...calendar]);
        expect((await q("select kind from season_dates order by on_date")).rows.map((r) => r.kind)).toEqual([
          "preseason_start",
          "cup_match",
          "league_start",
        ]);
        const periods = await q("select name, weekdays, sort_order from training_periods order by sort_order");
        expect(periods.rows).toEqual([
          { name: "Försäsong", weekdays: [1, 2, 4, 5], sort_order: 1 },
          { name: "Säsong", weekdays: [2, 4], sort_order: 2 },
        ]);
        expect((await q("select label, has_cup, squad_confirm_days from seasons")).rows).toEqual([
          { label: "2027", has_cup: true, squad_confirm_days: 14 },
        ]);
      },
      { commit: true },
    );
  });

  it("members read the calendar; leaders cannot change it", async () => {
    expect((await asUser(db, u.fitness, (q) => q("select * from training_periods"))).rows).toHaveLength(2);
    await expect(
      asUser(db, u.coach, (q) => q("select save_season_calendar($1, '2028', null, null, '[]', '[]')", [seasonId])),
    ).rejects.toThrow(/Not allowed/);
    expect((await asUser(db, u.outsider, (q) => q("select * from season_dates"))).rows).toHaveLength(0);
  });

  it("a date with only a month must be the first of the month", async () => {
    await expect(
      db.query("insert into season_dates (season_id, kind, on_date, exact) values ($1, 'cup_start', '2027-02-10', false)", [seasonId]),
    ).rejects.toThrow();
  });
});

describe("confirming the squad", () => {
  it("head coach and sporting director may confirm from the start", async () => {
    const { rows } = await db.query(
      "select r.key from club_permissions p join staff_roles r on r.id = p.staff_role_id where p.club_id = $1 order by r.key",
      [clubId],
    );
    expect(rows.map((r) => r.key)).toEqual(["head_coach", "sporting_director"]);
  });

  it("a player marked as not staying leaves the squad and comes back when the mark is undone", async () => {
    await asUser(db, u.coach, (q) => q("select set_squad_decision($1, $2, 'leaving')", [seasonId, playerId]), { commit: true });
    expect((await db.query("select is_active from players where id = $1", [playerId])).rows[0].is_active).toBe(false);
    expect((await db.query("select count(*)::int as n from players where id = $1", [playerId])).rows[0].n).toBe(1);
    await asUser(db, u.coach, (q) => q("select set_squad_decision($1, $2, 'staying')", [seasonId, playerId]), { commit: true });
    expect((await db.query("select is_active from players where id = $1", [playerId])).rows[0].is_active).toBe(true);
  });

  it("roles without the permission cannot mark, until the admin gives it", async () => {
    await expect(
      asUser(db, u.assistant, (q) => q("select set_squad_decision($1, $2, 'staying')", [seasonId, playerId])),
    ).rejects.toThrow(/Not allowed/);
    await expect(
      asUser(db, u.assistant, (q) =>
        q("insert into club_permissions (club_id, permission, staff_role_id) select $1, 'confirm_squad', id from staff_roles where club_id = $1 and key = 'assistant_coach'", [clubId]),
      ),
    ).rejects.toThrow();
    await asUser(
      db,
      u.admin,
      (q) =>
        q("insert into club_permissions (club_id, permission, staff_role_id) select $1, 'confirm_squad', id from staff_roles where club_id = $1 and key = 'assistant_coach'", [clubId]),
      { commit: true },
    );
    await asUser(db, u.assistant, (q) => q("select set_squad_decision($1, $2, null)", [seasonId, playerId]));
  });

  it("nobody writes decisions directly, and players of another team cannot be marked", async () => {
    await expect(
      asUser(db, u.admin, (q) => q("insert into squad_decisions (season_id, player_id, status) values ($1, $2, 'staying')", [seasonId, playerId])),
    ).rejects.toThrow();
    await expect(
      asUser(db, u.admin, (q) => q("select set_squad_decision($1, $2, 'staying')", [seasonId, otherPlayerId])),
    ).rejects.toThrow(/not in this team/);
  });
});
