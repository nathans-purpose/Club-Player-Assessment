import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Frånvaro av andra skäl än skada (TJ, 2026-12-26): every member reads it,
// admins, coaches and the sporting director write it (not medical staff,
// TJ 2026-12-26), and old ones are deleted.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let playerId: string;
let otherPlayerId: string;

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
  otherPlayerId = (
    await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Annan Spelare') returning id", [otherTeam])
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const addAbsence = (q: Client["query"], player = playerId, reason = "vacation") =>
  q("insert into player_absences (player_id, reason, from_on, until_on) values ($1, $2, current_date, current_date + 7)", [player, reason]);

describe("Frånvaro", () => {
  it("coaches, the sporting director and admins add an absence", async () => {
    await asUser(db, u.coach, (q) => addAbsence(q), { commit: true });
    await asUser(db, u.director, (q) => addAbsence(q, playerId, "studies"), { commit: true });
    await asUser(db, u.admin, (q) => addAbsence(q, playerId, "work"), { commit: true });
    const { rows } = await asUser(db, u.coach, (q) => q("select reason from player_absences order by reason"));
    expect(rows.map((r) => r.reason)).toEqual(["studies", "vacation", "work"]);
  });

  it("every member reads it, but medical staff and scouts cannot write", async () => {
    for (const who of [u.medical, u.scout]) {
      const read = await asUser(db, who, (q) => q("select * from player_absences"));
      expect(read.rows).toHaveLength(3);
      await expect(asUser(db, who, (q) => addAbsence(q))).rejects.toThrow();
      const del = await asUser(db, who, (q) => q("delete from player_absences"));
      expect(del.rowCount).toBe(0);
    }
  });

  it("another club sees nothing and cannot write here", async () => {
    const read = await asUser(db, u.otherCoach, (q) => q("select * from player_absences"));
    expect(read.rows).toHaveLength(0);
    await expect(asUser(db, u.otherCoach, (q) => addAbsence(q))).rejects.toThrow();
    await expect(asUser(db, u.coach, (q) => addAbsence(q, otherPlayerId))).rejects.toThrow();
  });

  it("a read-only member of the team cannot write", async () => {
    await expect(asUser(db, u.viewer, (q) => addAbsence(q))).rejects.toThrow(/read-only/);
  });

  it("only the four reasons, and the last day not before the first", async () => {
    await expect(asUser(db, u.coach, (q) => addAbsence(q, playerId, "knee"))).rejects.toThrow();
    await expect(
      asUser(db, u.coach, (q) =>
        q("insert into player_absences (player_id, reason, from_on, until_on) values ($1, 'busy', current_date, current_date - 1)", [playerId]),
      ),
    ).rejects.toThrow();
  });

  it("absences that ended over 12 months ago are deleted", async () => {
    await db.query(
      "insert into player_absences (player_id, reason, from_on, until_on) values ($1, 'vacation', current_date - 500, current_date - 400)",
      [playerId],
    );
    const purged = await asUser(db, u.scout, (q) => q<{ n: number }>("select public.purge_old_absences($1) as n", [teamId]));
    expect(purged.rows[0].n).toBe(0);
    const { rows } = await asUser(db, u.coach, (q) => q<{ n: number }>("select public.purge_old_absences($1) as n", [teamId]), { commit: true });
    expect(rows[0].n).toBe(1);
    const left = await db.query("select count(*)::int as n from player_absences");
    expect(left.rows[0].n).toBe(3);
  });

  it("a note is read and written only by those who record absences", async () => {
    const id = (
      await asUser(db, u.coach, (q) => q<{ id: string }>("select id from player_absences where reason = 'vacation' limit 1"))
    ).rows[0].id;
    await asUser(db, u.coach, (q) => q("insert into player_absence_notes (absence_id, note) values ($1, 'Bröllop i Göteborg')", [id]), {
      commit: true,
    });
    for (const who of [u.director, u.admin]) {
      const { rows } = await asUser(db, who, (q) => q("select note from player_absence_notes"));
      expect(rows).toEqual([{ note: "Bröllop i Göteborg" }]);
    }
    for (const who of [u.medical, u.scout, u.otherCoach]) {
      const { rows } = await asUser(db, who, (q) => q("select note from player_absence_notes"));
      expect(rows).toHaveLength(0);
      await expect(asUser(db, who, (q) => q("update player_absence_notes set note = 'x' where absence_id = $1", [id]))).resolves.toMatchObject({
        rowCount: 0,
      });
    }
    await expect(asUser(db, u.viewer, (q) => q("update player_absence_notes set note = 'x' where absence_id = $1", [id]))).rejects.toThrow(
      /read-only/,
    );
    await expect(asUser(db, u.coach, (q) => q("update player_absence_notes set note = repeat('a', 141) where absence_id = $1", [id]))).rejects.toThrow();
  });
  it("a coach may set Osäker or Skada, but no expected return and not over the medical staff", async () => {
    const p2 = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Spelare Två') returning id", [teamId])).rows[0].id;
    const upsert = (status: string) =>
      `insert into player_availability (player_id, status) values ('${p2}', '${status}')
       on conflict (player_id) do update set status = excluded.status`;
    await asUser(db, u.coach, (q) => q(upsert("limited")), { commit: true });
    expect((await db.query("select status, set_by_coach from player_availability where player_id = $1", [p2])).rows).toEqual([
      { status: "limited", set_by_coach: true },
    ]);
    // Back to Spelbar and Skada (Ej spelbar, no detail) are fine; an expected return is not.
    await asUser(db, u.director, (q) => q(upsert("available")));
    await asUser(db, u.coach, (q) => q(upsert("unavailable")), { commit: true });
    expect((await db.query("select status, set_by_coach from player_availability where player_id = $1", [p2])).rows).toEqual([
      { status: "unavailable", set_by_coach: true },
    ]);
    await expect(
      asUser(db, u.coach, (q) => q("update player_availability set expected_back = '2030-01-01' where player_id = $1", [p2])),
    ).rejects.toThrow(/row-level security/);
    // A scout may not at all.
    await expect(asUser(db, u.scout, (q) => q(upsert("available")))).rejects.toThrow(/row-level security/);
    // The medical staff take it over; then it is locked for the coach.
    await asUser(db, u.medical, (q) => q(upsert("limited")), { commit: true });
    expect((await db.query("select set_by_coach from player_availability where player_id = $1", [p2])).rows).toEqual([{ set_by_coach: false }]);
    await expect(asUser(db, u.coach, (q) => q(upsert("available")))).rejects.toThrow(/row-level security/);
    await expect(asUser(db, u.coach, (q) => q("delete from player_availability where player_id = $1", [p2]))).resolves.toMatchObject({ rowCount: 0 });
  });
});
