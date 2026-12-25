import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Injuries and illness are health data: only the medical role reads or writes
// them, only after consent, and withdrawn consent deletes them.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let playerId: string;
let otherPlayerId: string;

const u = {} as Record<"admin" | "coach" | "medical" | "medicalViewer" | "otherMedical", string>;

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
  u.medical = await createUser(db, "med@example.test");
  u.medicalViewer = await createUser(db, "medview@example.test");
  u.otherMedical = await createUser(db, "othermed@example.test");

  clubId = await newClub(u.admin, "testklubb");
  for (const id of [u.coach, u.medical, u.medicalViewer]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.coach, "head_coach");
  await setRole(clubId, u.medical, "medical");
  await setRole(clubId, u.medicalViewer, "medical");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  playerId = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Spelare Ett') returning id", [teamId]))
    .rows[0].id;
  // Read-only on this team.
  await db.query("update club_members set all_teams = false where club_id = $1 and user_id = $2", [clubId, u.medicalViewer]);
  await db.query("insert into team_access (club_id, team_id, user_id, level) values ($1, $2, $3, 'viewer')", [clubId, teamId, u.medicalViewer]);

  const otherAdmin = await createUser(db, "otheradmin@example.test");
  const otherClub = await newClub(otherAdmin, "annan");
  await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [otherClub, u.otherMedical]);
  await setRole(otherClub, u.otherMedical, "medical");
  const otherTeam = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [otherClub]))
    .rows[0].id;
  otherPlayerId = (
    await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Annan Spelare') returning id", [otherTeam])
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const addInjury = (q: Client["query"], player = playerId) =>
  q(
    `insert into player_injuries (player_id, kind, type_key, side, started_on, expected_back)
     values ($1, 'injury', 'ankle_sprain', 'left', current_date, current_date + 14)`,
    [player],
  );

describe("Skador", () => {
  it("nothing can be recorded before the player has agreed", async () => {
    await expect(asUser(db, u.medical, (q) => addInjury(q))).rejects.toThrow(/has not agreed/);
  });

  it("only the medical role records consent", async () => {
    for (const who of [u.admin, u.coach]) {
      await expect(
        asUser(db, who, (q) => q("insert into player_health_consents (player_id, given_by) values ($1, 'player')", [playerId])),
      ).rejects.toThrow();
    }
    await asUser(db, u.medical, (q) => q("insert into player_health_consents (player_id, given_by) values ($1, 'guardian')", [playerId]), {
      commit: true,
    });
  });

  it("the medical role records an injury after consent", async () => {
    await asUser(db, u.medical, (q) => addInjury(q), { commit: true });
    const { rows } = await asUser(db, u.medical, (q) => q("select type_key, side from player_injuries"));
    expect(rows).toEqual([{ type_key: "ankle_sprain", side: "left" }]);
  });

  it("admins and coaches neither see nor change it", async () => {
    for (const who of [u.admin, u.coach]) {
      const read = await asUser(db, who, (q) => q("select * from player_injuries"));
      expect(read.rows).toHaveLength(0);
      const consent = await asUser(db, who, (q) => q("select * from player_health_consents"));
      expect(consent.rows).toHaveLength(0);
      await expect(asUser(db, who, (q) => addInjury(q))).rejects.toThrow();
      const upd = await asUser(db, who, (q) => q("update player_injuries set note = 'x'"));
      expect(upd.rowCount).toBe(0);
    }
  });

  it("medical staff of another club see nothing and cannot write here", async () => {
    const read = await asUser(db, u.otherMedical, (q) => q("select * from player_injuries"));
    expect(read.rows).toHaveLength(0);
    await expect(
      asUser(db, u.otherMedical, (q) => q("insert into player_health_consents (player_id, given_by) values ($1, 'player')", [playerId])),
    ).rejects.toThrow();
    await expect(asUser(db, u.medical, (q) => addInjury(q, otherPlayerId))).rejects.toThrow();
  });

  it("a medical member without access to the team sees nothing", async () => {
    await db.query("delete from team_access where user_id = $1", [u.medicalViewer]);
    const read = await asUser(db, u.medicalViewer, (q) => q("select * from player_injuries"));
    expect(read.rows).toHaveLength(0);
    await db.query("insert into team_access (club_id, team_id, user_id, level) values ($1, $2, $3, 'viewer')", [clubId, teamId, u.medicalViewer]);
  });

  it("a read-only member of the team cannot write", async () => {
    await expect(asUser(db, u.medicalViewer, (q) => q("update player_injuries set note = 'x'"))).rejects.toThrow(/read-only/);
  });

  it("an own type needs its own name", async () => {
    await expect(
      asUser(db, u.medical, (q) =>
        q("insert into player_injuries (player_id, kind, type_key) values ($1, 'injury', 'other')", [playerId]),
      ),
    ).rejects.toThrow();
  });

  it("everyone sees when the player is expected back, but not why", async () => {
    await asUser(
      db,
      u.medical,
      (q) =>
        q("insert into player_availability (player_id, status, expected_back) values ($1, 'unavailable', current_date + 14)", [
          playerId,
        ]),
      { commit: true },
    );
    const { rows } = await asUser(db, u.coach, (q) => q("select status, expected_back is not null as has_date from player_availability"));
    expect(rows).toEqual([{ status: "unavailable", has_date: true }]);
  });

  it("injuries 12 months after the player came back are deleted", async () => {
    await asUser(
      db,
      u.medical,
      async (q) => {
        await q(
          `insert into player_injuries (player_id, kind, type_key, started_on, back_on)
           values ($1, 'illness', 'cold', current_date - 400, current_date - 398)`,
          [playerId],
        );
        // A coach's call does nothing.
        expect((await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u.coach, role: "authenticated" })])).rowCount).toBe(1);
        expect((await q<{ n: number }>("select purge_old_injuries($1) as n", [teamId])).rows[0].n).toBe(0);
        await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: u.medical, role: "authenticated" })]);
        expect((await q<{ n: number }>("select purge_old_injuries($1) as n", [teamId])).rows[0].n).toBe(1);
        expect((await q("select * from player_injuries")).rows).toHaveLength(1);
      },
    );
  });

  it("withdrawn consent deletes the player's injuries", async () => {
    await asUser(db, u.medical, async (q) => {
      await q("delete from player_health_consents where player_id = $1", [playerId]);
      expect((await q("select * from player_injuries")).rows).toHaveLength(0);
    });
  });
});
