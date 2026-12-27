import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Matcher, Fys and Scouting: who reads and writes what.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let seasonId: string;
let matchId: string;
let playerId: string;
let otherTeamPlayerId: string;

const u = {} as Record<
  "admin" | "coach" | "analyst" | "fitness" | "medical" | "scout" | "gkCoach" | "outsider",
  string
>;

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
  u.medical = await createUser(db, "med@example.test");
  u.scout = await createUser(db, "scout@example.test");
  u.gkCoach = await createUser(db, "gk@example.test");
  u.outsider = await createUser(db, "out@example.test");

  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.analyst, u.fitness, u.medical, u.scout, u.gkCoach]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.analyst, "recruitment");
  await setRole(u.fitness, "assistant_coach");
  await setRole(u.medical, "medical");
  await setRole(u.scout, "recruitment");
  await setRole(u.gkCoach, "assistant_coach");

  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  seasonId = (await db.query<{ id: string }>("insert into seasons (team_id, label) values ($1, '2026') returning id", [teamId])).rows[0].id;
  matchId = (
    await db.query<{ id: string }>(
      "insert into season_matches (season_id, opponent, goals_for, goals_against) values ($1, 'Norrby', 1, 2) returning id",
      [seasonId],
    )
  ).rows[0].id;
  playerId = (await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Spelare Ett') returning id", [teamId])).rows[0].id;

  const otherAdmin = await createUser(db, "other@example.test");
  const otherClub = await asUser(
    db,
    otherAdmin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id", [otherAdmin])).rows[0].id,
    { commit: true },
  );
  const otherTeam = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [otherClub])).rows[0].id;
  otherTeamPlayerId = (
    await db.query<{ id: string }>("insert into players (team_id, full_name) values ($1, 'Annan Spelare') returning id", [otherTeam])
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const report = (players: unknown[]) => [
  matchId,
  JSON.stringify({ opp_long_short: 1, opp_press_block: 4, summary: "Bra" }),
  JSON.stringify([{ aspect: "build_up", score: 3, note: "Långt för ofta" }]),
  JSON.stringify(players),
];

describe("Matcher", () => {
  it("the recruitment team saves a whole match evaluation and saving again replaces it", async () => {
    await asUser(
      db,
      u.analyst,
      async (q) => {
        await q("select save_match_report($1, $2::jsonb, $3::jsonb, $4::jsonb)", report([{ player_id: playerId, started: true, minutes: 90, rating: 7 }]));
        await q("select save_match_report($1, $2::jsonb, $3::jsonb, $4::jsonb)", report([{ player_id: playerId, started: true, minutes: 62, rating: 5 }]));
        const { rows } = await q("select minutes, rating from match_report_players");
        expect(rows).toEqual([{ minutes: 62, rating: 5 }]);
      },
      { commit: true },
    );
  });

  it("every member reads it; the medical role and outsiders cannot write it", async () => {
    const read = await asUser(db, u.medical, (q) => q("select * from match_report_players"));
    expect(read.rows).toHaveLength(1);
    await expect(
      asUser(db, u.medical, (q) => q("select save_match_report($1, $2::jsonb, $3::jsonb, $4::jsonb)", report([])) ),
    ).rejects.toThrow();
    const outsider = await asUser(db, u.outsider, (q) => q("select * from match_reports"));
    expect(outsider.rows).toHaveLength(0);
  });

  it("a player from another club cannot be put in a report", async () => {
    await expect(
      asUser(db, u.coach, (q) =>
        q("select save_match_report($1, $2::jsonb, $3::jsonb, $4::jsonb)", report([{ player_id: otherTeamPlayerId, minutes: 90 }])),
      ),
    ).rejects.toThrow(/not in this team/);
  });
});

describe("Fys", () => {
  it("a Hjälptränare saves a session with absences and ratings", async () => {
    await asUser(db, u.fitness, async (q) => {
      const { rows } = await q<{ id: string }>("select save_training_session($1, null, '2026-09-15', 'training', $2::uuid[]) as id", [
        teamId,
        [playerId],
      ]);
      expect(rows[0].id).toBeTruthy();
      await q("insert into fitness_ratings (player_id, quality, rating, test_result) values ($1, 'speed', 8, '30 m: 4,12 s')", [playerId]);
    });
  });

  it("the recruitment team and the medical role cannot register training", async () => {
    for (const who of [u.analyst, u.medical]) {
      await expect(
        asUser(db, who, (q) => q("select save_training_session($1, null, '2026-09-15', 'training', '{}')", [teamId])),
      ).rejects.toThrow();
    }
  });

  it("only medical staff and admins set Ej spelbar, and there is no field for a reason on it", async () => {
    await asUser(db, u.medical, (q) =>
      q("insert into player_availability (player_id, status) values ($1, 'limited')", [playerId]),
    );
    await expect(
      asUser(db, u.analyst, (q) => q("insert into player_availability (player_id, status) values ($1, 'limited')", [playerId])),
    ).rejects.toThrow();
    // Coaches may mark Osäker or Skada (TJ, 2026-12-27), but not change what the medical staff set.
    await expect(
      asUser(db, u.gkCoach, (q) => q("update player_availability set status = 'available' where player_id = $1", [playerId])),
    ).resolves.toMatchObject({ rowCount: 0 });
    const { rows } = await db.query(
      "select column_name from information_schema.columns where table_name = 'player_availability' order by ordinal_position",
    );
    expect(rows.map((r) => r.column_name)).toEqual(["player_id", "status", "updated_by", "created_at", "updated_at", "expected_back", "set_by_coach"]);
  });

  it("coaches set birth year and contract year; the medical role cannot", async () => {
    await asUser(db, u.coach, (q) => q("select set_player_details($1, 2004::smallint, null)", [playerId]));
    await expect(asUser(db, u.medical, (q) => q("select set_player_details($1, 2004::smallint, null)", [playerId]))).rejects.toThrow(
      /Not allowed/,
    );
    await expect(asUser(db, u.coach, (q) => q("select set_player_details($1, 2004::smallint, null)", [otherTeamPlayerId]))).rejects.toThrow(
      /Not allowed/,
    );
  });
});

describe("Scouting", () => {
  let scoutedId: string;

  it("the recruitment team adds a player and a report with ratings", async () => {
    scoutedId = await asUser(
      db,
      u.scout,
      async (q) => {
        const { rows } = await q<{ id: string }>(
          "insert into scouted_players (team_id, full_name, birth_year, position_group) values ($1, 'Påhittad Spelare', 2008, 'CB') returning id",
          [teamId],
        );
        await q("insert into scout_reports (scouted_player_id, ratings, summary) values ($1, $2::jsonb, 'Stark i luften')", [
          rows[0].id,
          JSON.stringify({ heading: 8, positioning: 7 }),
        ]);
        return rows[0].id;
      },
      { commit: true },
    );
  });

  it("rejects ratings outside 1–10", async () => {
    await expect(
      asUser(db, u.scout, (q) =>
        q("insert into scout_reports (scouted_player_id, ratings) values ($1, $2::jsonb)", [scoutedId, JSON.stringify({ heading: 11 })]),
      ),
    ).rejects.toThrow(/Invalid rating/);
  });

  it("the medical role and outsiders do not see scouted players; coaches and the recruitment team do", async () => {
    for (const who of [u.medical, u.outsider]) {
      const { rows } = await asUser(db, who, (q) => q("select * from scouted_players"));
      expect(rows).toHaveLength(0);
    }
    for (const who of [u.coach, u.gkCoach, u.analyst]) {
      const { rows } = await asUser(db, who, (q) => q("select * from scouted_players"));
      expect(rows).toHaveLength(1);
    }
  });

  it("only the author edits a report", async () => {
    const { rowCount } = await asUser(db, u.coach, (q) => q("update scout_reports set summary = 'Ändrad'"));
    expect(rowCount).toBe(0);
  });

  it("closed players are archived, not purged, until two years after closing", async () => {
    await db.query("update scouted_players set status = 'closed', closed_at = now() - interval '13 months' where id = $1", [scoutedId]);
    const purge = () => asUser(db, u.scout, (q) => q<{ n: number }>("select purge_closed_scouted_players($1) as n", [teamId]));
    expect((await purge()).rows[0].n).toBe(0);
    await db.query("update scouted_players set closed_at = now() - interval '25 months' where id = $1", [scoutedId]);
    expect((await purge()).rows[0].n).toBe(1);
  });

  it("the sporting director sets needs; the scout only reads them", async () => {
    await db.query(
      `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = 'sporting_director')
       where club_id = $1 and user_id = $2`,
      [clubId, u.coach],
    );
    await asUser(db, u.coach, (q) =>
      q("insert into squad_needs (team_id, year, position_group, wanted) values ($1, 2027, 'CB', 4)", [teamId]),
    );
    await expect(
      asUser(db, u.scout, (q) => q("insert into squad_needs (team_id, year, position_group, wanted) values ($1, 2027, 'CB', 4)", [teamId])),
    ).rejects.toThrow();
    await setRole(u.coach, "head_coach");
  });
});
