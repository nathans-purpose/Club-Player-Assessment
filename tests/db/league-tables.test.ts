import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Tabell: everyone in the club reads the tables, the board too; only admins
// change them. The club's FOGIS key is set and read by admins only, and never
// through the table itself.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;
let teamId: string;
let seasonId: string;
let otherSeasonId: string;

const u = {} as Record<"admin" | "coach" | "board" | "outsider", string>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.board = await createUser(db, "board@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.board]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = 'board') where club_id = $1 and user_id = $2`,
    [clubId, u.board],
  );
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  seasonId = (await db.query<{ id: string }>("insert into seasons (team_id, label) values ($1, '2026') returning id", [teamId])).rows[0].id;
  otherClubId = (
    await db.query<{ id: string }>("insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id", [u.outsider])
  ).rows[0].id;
  const otherTeam = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [otherClubId])).rows[0].id;
  otherSeasonId = (await db.query<{ id: string }>("insert into seasons (team_id, label) values ($1, '2026') returning id", [otherTeam])).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const rows = JSON.stringify([{ position: 1, team: "Testklubb", played: 22, wins: 10, draws: 2, losses: 10, goalsFor: 30, goalsAgainst: 30, points: 32, own: true }]);

describe("league tables", () => {
  it("is off for clubs until an admin turns it on", async () => {
    const { rows: r } = await db.query<{ features: string[] }>("select features from clubs where id = $1", [clubId]);
    expect(r[0].features).not.toContain("table");
    await db.query("update clubs set features = features || array['table'] where id = $1", [clubId]);
  });

  it("is written by admins only", async () => {
    const insert = (userId: string) =>
      asUser(db, userId, (q) =>
        q("insert into league_tables (team_id, season_id, name, rows) values ($1, $2, 'Division 4', $3)", [teamId, seasonId, rows]),
      );
    await expect(insert(u.coach)).rejects.toThrow(/row-level security/);
    await expect(insert(u.outsider)).rejects.toThrow(/row-level security/);
    await asUser(db, u.admin, (q) => q("insert into league_tables (team_id, season_id, name, rows) values ($1, $2, 'Division 4', $3)", [teamId, seasonId, rows]), {
      commit: true,
    });
  });

  it("is read by everyone in the club, the board too, and nobody outside", async () => {
    const count = (userId: string) =>
      asUser(db, userId, async (q) => Number((await q("select count(*) from league_tables where team_id = $1", [teamId])).rows[0].count));
    expect(await count(u.board)).toBe(1);
    expect(await count(u.coach)).toBe(1);
    expect(await count(u.outsider)).toBe(0);
  });

  it("must use the team's own season", async () => {
    await expect(
      db.query("insert into league_tables (team_id, season_id, name) values ($1, $2, 'X')", [teamId, otherSeasonId]),
    ).rejects.toThrow(/another team/);
  });
});

describe("FOGIS key", () => {
  it("is set and read by admins only", async () => {
    await expect(asUser(db, u.coach, (q) => q("select set_fogis_key($1, 'abcdefgh12345678')", [clubId]))).rejects.toThrow(/admin/);
    await asUser(db, u.admin, (q) => q("select set_fogis_key($1, 'abcdefgh12345678')", [clubId]), { commit: true });
    const read = (userId: string, club = clubId) =>
      asUser(db, userId, async (q) => (await q<{ k: string | null }>("select fogis_key($1) as k", [club])).rows[0].k);
    expect(await read(u.admin)).toBe("abcdefgh12345678");
    expect(await read(u.coach)).toBeNull();
    expect(await read(u.board)).toBeNull();
  });

  it("shows only the last four characters, to admins", async () => {
    const hint = (userId: string) =>
      asUser(db, userId, async (q) => (await q<{ key_hint: string }>("select key_hint from fogis_links where club_id = $1", [clubId])).rows[0]?.key_hint);
    expect(await hint(u.admin)).toBe("5678");
    expect(await hint(u.coach)).toBeUndefined();
  });

  it("can't be pointed at another club's secret", async () => {
    await asUser(db, u.outsider, (q) => q("select set_fogis_key($1, 'otherclub-key-9999')", [otherClubId]), { commit: true });
    const other = (await db.query<{ key_secret_id: string }>("select key_secret_id from fogis_links where club_id = $1", [otherClubId])).rows[0].key_secret_id;
    await expect(
      asUser(db, u.admin, (q) => q("update fogis_links set key_secret_id = $1 where club_id = $2", [other, clubId])),
    ).rejects.toThrow(/permission denied/);
  });

  it("is removed with its secret", async () => {
    await asUser(db, u.admin, (q) => q("select remove_fogis_key($1)", [clubId]), { commit: true });
    expect((await db.query("select 1 from fogis_links where club_id = $1", [clubId])).rowCount).toBe(0);
    expect((await db.query("select 1 from vault.secrets where name = $1", [`fogis_${clubId}`])).rowCount).toBe(0);
  });
});
