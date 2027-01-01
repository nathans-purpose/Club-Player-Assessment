import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Frånvarohistorik (TJ, 2027-01-01): every change of a player's status is
// kept as a stretch in player_availability_log, by a trigger. Every member of
// the club reads it, nobody writes it directly, and it never holds a cause.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let playerId: string;

const u = {} as Record<"admin" | "coach" | "director" | "medical" | "scout" | "viewer" | "otherCoach", string>;

async function setRole(club: string, userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [club, userId, key],
  );
}

async function newClub(admin: string, slug: string) {
  return asUser(
    db,
    admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ($1, $1, $2) returning id", [slug, admin])).rows[0].id,
    { commit: true },
  );
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.director = await createUser(db, "director@example.test");
  u.medical = await createUser(db, "med@example.test");
  u.scout = await createUser(db, "scout@example.test");
  u.viewer = await createUser(db, "viewer@example.test");
  u.otherCoach = await createUser(db, "othercoach@example.test");

  clubId = await newClub(u.admin, "testklubb");
  for (const id of [u.coach, u.director, u.medical, u.scout, u.viewer]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.coach, "head_coach");
  await setRole(clubId, u.director, "sporting_director");
  await setRole(clubId, u.medical, "medical");
  await setRole(clubId, u.scout, "scout");
  await setRole(clubId, u.viewer, "head_coach");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  playerId = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Spelare Ett') returning id", [teamId]))
    .rows[0].id;
  await db.query("update club_members set all_teams = false where club_id = $1 and user_id = $2", [clubId, u.viewer]);
  await db.query("insert into team_access (club_id, team_id, user_id, level) values ($1, $2, $3, 'viewer')", [clubId, teamId, u.viewer]);

  const otherAdmin = await createUser(db, "otheradmin@example.test");
  const otherClub = await newClub(otherAdmin, "annan");
  await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [otherClub, u.otherCoach]);
  await setRole(otherClub, u.otherCoach, "head_coach");
  const otherTeam = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [otherClub]))
    .rows[0].id;
  await db.query("insert into players (team_id, full_name) values ($1, 'Annan Spelare')", [otherTeam]);
});

afterAll(async () => {
  await drop?.();
});

const status = (user: string, value: string, player = playerId) =>
  asUser(
    db,
    user,
    (q) =>
      q(
        `insert into player_availability (player_id, status) values ($1, $2)
         on conflict (player_id) do update set status = excluded.status`,
        [player, value],
      ),
    { commit: true },
  );

const log = async (player = playerId) =>
  (
    await db.query<{ status: string; set_by_coach: boolean; from_past: boolean; until_on: string | null }>(
      `select status, set_by_coach, from_on < current_date as from_past, until_on::text
       from player_availability_log where player_id = $1 order by from_on, created_at`,
      [player],
    )
  ).rows;

describe("Frånvarohistorik", () => {
  it("opens a stretch when a player stops being Spelbar, and a same-day change replaces it", async () => {
    await status(u.coach, "limited");
    expect(await log()).toEqual([{ status: "limited", set_by_coach: true, from_past: false, until_on: null }]);
    // The same day: medical staff set Ej spelbar. A stretch of only today is a correction.
    await status(u.medical, "unavailable");
    expect(await log()).toEqual([{ status: "unavailable", set_by_coach: false, from_past: false, until_on: null }]);
  });

  it("closes yesterday's stretch when the status changes", async () => {
    await db.query("update player_availability_log set from_on = current_date - 10 where player_id = $1", [playerId]);
    await status(u.medical, "available");
    const rows = await log();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "unavailable", from_past: true });
    expect(rows[0].until_on).toBe((await db.query<{ d: string }>("select (current_date - 1)::text as d")).rows[0].d);
    // A coach cannot change what the medical staff set; the medical staff can.
    await status(u.medical, "limited");
    expect((await log()).map((r) => [r.status, r.until_on === null])).toEqual([
      ["unavailable", false],
      ["limited", true],
    ]);
  });

  it("is read by every member of the club, not by other clubs", async () => {
    for (const who of [u.admin, u.coach, u.director, u.medical, u.scout, u.viewer]) {
      const { rows } = await asUser(db, who, (q) => q("select status from player_availability_log where player_id = $1", [playerId]));
      expect(rows.length).toBe(2);
    }
    const { rows } = await asUser(db, u.otherCoach, (q) => q("select 1 from player_availability_log"));
    expect(rows).toEqual([]);
  });

  it("cannot be written directly", async () => {
    await expect(
      asUser(db, u.admin, (q) => q("insert into player_availability_log (player_id, status) values ($1, 'unavailable')", [playerId])),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, u.admin, (q) => q("update player_availability_log set until_on = current_date where player_id = $1", [playerId])),
    ).rejects.toThrow(/permission denied/);
  });

  it("purges stretches that ended more than 12 months ago", async () => {
    await db.query(
      `insert into player_availability_log (player_id, status, from_on, until_on)
       values ($1, 'limited', current_date - 500, current_date - 450)`,
      [playerId],
    );
    const { rows } = await asUser(db, u.viewer, (q) => q<{ n: number }>("select purge_old_availability_log($1) as n", [teamId]), { commit: true });
    expect(rows[0].n).toBe(1);
    expect(await log()).toHaveLength(2);
  });
});
