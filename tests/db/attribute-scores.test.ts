import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// The player card per position: attribute scores from the requirement profile.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let seasonId: string;
let playerId: string;
const u = {} as Record<"coach" | "other" | "outsider", string>;

/** Saves a draft (or with submit, submits) with these attribute scores; null leaves them. */
const save = (userId: string, attributes: Record<string, number> | null, submit = false) =>
  asUser(
    db,
    userId,
    (q) =>
      q("select * from save_assessment($1, $2, $3, '', '[]', '[]', '[]', $4)", [
        seasonId,
        playerId,
        submit,
        attributes === null
          ? null
          : JSON.stringify(Object.entries(attributes).map(([attribute_key, score]) => ({ attribute_key, score }))),
      ]),
    { commit: true },
  );

const scoresOf = async (userId: string) =>
  (
    await db.query<{ attribute_key: string; score: number }>(
      `select s.attribute_key, s.score from assessment_attribute_scores s
       join assessments a on a.id = s.assessment_id
       where a.player_id = $1 and a.leader_id = $2 order by 1`,
      [playerId, userId],
    )
  ).rows;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.coach = await createUser(db, "coach@example.test");
  u.other = await createUser(db, "other@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await asUser(
    db,
    u.coach,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.coach]))
        .rows[0].id,
    { commit: true },
  );
  await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, u.other]);
  const teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId]))
    .rows[0].id;
  seasonId = (
    await db.query<{ id: string }>("insert into seasons (team_id, label, match_count) values ($1, '2026', 22) returning id", [teamId])
  ).rows[0].id;
  playerId = (
    await db.query<{ id: string }>(
      "insert into players (team_id, shirt_number, full_name, squad_group) values ($1, '4', 'Testspelare', 'FÖ') returning id",
      [teamId],
    )
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

describe("attribute scores", () => {
  it("are saved with the assessment and replaced as a whole", async () => {
    await save(u.coach, { heading: 8, speed: 4 });
    await save(u.coach, { heading: 6 });
    expect(await scoresOf(u.coach)).toEqual([{ attribute_key: "heading", score: 6 }]);
  });

  it("are left as they are by callers that do not send them", async () => {
    await save(u.coach, null);
    expect(await scoresOf(u.coach)).toEqual([{ attribute_key: "heading", score: 6 }]);
  });

  it("a draft's scores are private, a submitted one's are read by the club", async () => {
    const read = (userId: string) =>
      asUser(db, userId, async (q) => (await q("select * from assessment_attribute_scores")).rowCount);
    expect(await read(u.other)).toBe(0);
    await save(u.coach, { heading: 7 }, true);
    expect(await read(u.other)).toBe(1);
    expect(await read(u.outsider)).toBe(0);
  });

  it("nobody writes another leader's scores", async () => {
    const changed = await asUser(db, u.other, async (q) => (await q("update assessment_attribute_scores set score = 1")).rowCount);
    expect(changed).toBe(0);
  });

  it("outsiders cannot score the club's players", async () => {
    await expect(save(u.outsider, { heading: 5 })).rejects.toThrow();
  });

  it("scores must be 1–10 with a valid key", async () => {
    await expect(save(u.other, { heading: 11 })).rejects.toThrow();
    await expect(save(u.other, { "Not a key": 5 })).rejects.toThrow();
  });
});
