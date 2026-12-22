import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Taktik: everyone in the club reads the tactics; coaches, analysts, sporting
// directors and admins change them.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let otherTeamId: string;

const u = {} as Record<"admin" | "coach" | "analyst" | "fitness" | "outsider", string>;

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
  u.analyst = await createUser(db, "analyst@example.test");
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
  for (const id of [u.coach, u.analyst, u.fitness]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.coach, "head_coach");
  await setRole(u.analyst, "analyst");
  await setRole(u.fitness, "fitness_coach");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  const otherClub = (
    await db.query<{ id: string }>("insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id", [u.outsider])
  ).rows[0].id;
  otherTeamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [otherClub])).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const insert = (userId: string, team: () => string) =>
  asUser(db, userId, async (q) =>
    (
      await q(
        `insert into team_tactics (team_id, name, formation_in, formation_out, lineup, bench, situations)
         values ($1, 'Hemma', '4-3-3', '4-4-2', '{"gk": "x"}', '[]', '[]')`,
        [team()],
      )
    ).rowCount,
  );

describe("team_tactics", () => {
  it("lets coaches, analysts and admins write, not the fitness coach", async () => {
    expect(await insert(u.coach, () => teamId)).toBe(1);
    expect(await insert(u.analyst, () => teamId)).toBe(1);
    expect(await insert(u.admin, () => teamId)).toBe(1);
    await expect(insert(u.fitness, () => teamId)).rejects.toThrow(/row-level security/);
    await expect(insert(u.coach, () => otherTeamId)).rejects.toThrow(/row-level security/);
  });

  it("is read by everyone in the club and nobody outside", async () => {
    await db.query("insert into team_tactics (team_id, name, formation_in, formation_out) values ($1, 'Borta', '4-4-2', '4-4-2')", [teamId]);
    const count = (userId: string) =>
      asUser(db, userId, async (q) => Number((await q("select count(*) from team_tactics where team_id = $1", [teamId])).rows[0].count));
    expect(await count(u.fitness)).toBe(1);
    expect(await count(u.outsider)).toBe(0);
  });

  it("can't be changed by the fitness coach or moved to another team", async () => {
    const id = (await db.query<{ id: string }>("select id from team_tactics where team_id = $1 limit 1", [teamId])).rows[0].id;
    expect(await asUser(db, u.fitness, async (q) => (await q("update team_tactics set name = 'X' where id = $1", [id])).rowCount)).toBe(0);
    expect(await asUser(db, u.coach, async (q) => (await q("update team_tactics set name = 'Ny' where id = $1", [id])).rowCount)).toBe(1);
    await expect(db.query("update team_tactics set team_id = $1 where id = $2", [otherTeamId, id])).rejects.toThrow(/another team/);
  });

  it("limits the bench and refuses an unknown mentality", async () => {
    await expect(
      db.query("insert into team_tactics (team_id, name, formation_in, formation_out, bench) values ($1, 'A', '4-4-2', '4-4-2', $2)", [
        teamId,
        JSON.stringify(Array.from({ length: 10 }, (_, i) => String(i))),
      ]),
    ).rejects.toThrow(/check/);
    await expect(
      db.query("insert into team_tactics (team_id, name, formation_in, formation_out, mentality) values ($1, 'A', '4-4-2', '4-4-2', 'wild')", [teamId]),
    ).rejects.toThrow(/check/);
  });
});
