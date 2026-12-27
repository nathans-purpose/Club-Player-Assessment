import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Bedömning (TJ 2026-12-27): how a team's players are assessed (per position
// all attributes, or an own list), and that only the head coach and the sporting director
// change it, with the admins standing in when nobody holds either role.

let db: Client;
let drop: () => Promise<void>;

const u = {} as Record<"admin" | "coach" | "director" | "assistant" | "board", string>;
let clubId: string;
let teamId: string;

async function setRole(clubIdArg: string, userId: string, key: string | null) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubIdArg, userId, key],
  );
}

const setMode = (userId: string, team: string, mode: string) =>
  asUser(db, userId, (q) => q("select set_assessment_mode($1, $2)", [team, mode]), { commit: true });

const profile = JSON.stringify([{ position_group: "ST", attribute_key: "passing_short", importance: 2 }]);
const saveProfile = (userId: string, team: string) =>
  asUser(db, userId, (q) => q("select save_position_profile($1, $2::jsonb)", [team, profile]));

const modeOf = async (team: string) =>
  (await db.query<{ assessment_mode: string | null }>("select assessment_mode from teams where id = $1", [team])).rows[0]
    .assessment_mode;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.director = await createUser(db, "sd@example.test");
  u.assistant = await createUser(db, "assistant@example.test");
  u.board = await createUser(db, "board@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.director, u.assistant, u.board]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  // The creator is an admin on the board, not a coach.
  await setRole(clubId, u.admin, "board");
  await setRole(clubId, u.director, "sporting_director");
  await setRole(clubId, u.assistant, "assistant_coach");
  await setRole(clubId, u.board, "board");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

describe("assessment mode", () => {
  it("is unset for a new team and readable by members", async () => {
    const read = await asUser(db, u.assistant, async (q) => (await q("select assessment_mode from teams where id = $1", [teamId])).rows);
    expect(read).toEqual([{ assessment_mode: null }]);
  });

  it("is set by the head coach and the sporting director", async () => {
    await setMode(u.coach, teamId, "all");
    expect(await modeOf(teamId)).toBe("all");
    await setMode(u.director, teamId, "position");
    expect(await modeOf(teamId)).toBe("position");
  });

  it("is refused for other roles, an admin outside those roles and outsiders", async () => {
    for (const id of [u.assistant, u.board, u.admin]) {
      await expect(setMode(id, teamId, "custom")).rejects.toThrow(/head coach and the sporting director/);
    }
    const outsider = await createUser(db, "out@example.test");
    await expect(setMode(outsider, teamId, "custom")).rejects.toThrow(/head coach and the sporting director/);
    expect(await modeOf(teamId)).toBe("position");
  });

  it("only takes the three known ways", async () => {
    await expect(setMode(u.coach, teamId, "common")).rejects.toThrow(/Unknown assessment mode/);
  });

  it("counts a further role (head coach beside another main role)", async () => {
    await db.query(
      "insert into club_member_roles (club_id, user_id, staff_role_id) select $1, $2, id from staff_roles where club_id = $1 and key = 'head_coach'",
      [clubId, u.board],
    );
    await setMode(u.board, teamId, "custom");
    expect(await modeOf(teamId)).toBe("custom");
    await db.query("delete from club_member_roles where club_id = $1 and user_id = $2", [clubId, u.board]);
  });
});

describe("own list", () => {
  const save = (userId: string, list: unknown) =>
    asUser(db, userId, (q) => q("select save_assessment_list($1, $2::jsonb)", [teamId, JSON.stringify(list)]), { commit: true });

  it("is saved whole by the head coach and the sporting director", async () => {
    await save(u.coach, { passing_short: 3, speed: 2 });
    await save(u.director, { passing_short: 3, speed: 2, finishing: 2 });
    const { rows } = await db.query("select assessment_list from teams where id = $1", [teamId]);
    expect(rows[0].assessment_list).toEqual({ passing_short: 3, speed: 2, finishing: 2 });
  });

  it("is refused for others and for bad values", async () => {
    await expect(save(u.assistant, { speed: 2 })).rejects.toThrow(/head coach and the sporting director/);
    await expect(save(u.coach, { speed: 5 })).rejects.toThrow(/Unknown attribute or importance/);
    await expect(save(u.coach, { "Bad key": 2 })).rejects.toThrow(/Unknown attribute or importance/);
    await expect(save(u.coach, ["speed"])).rejects.toThrow(/must be an object/);
  });
});

describe("requirement profile and categories", () => {
  it("the head coach and the sporting director save the profile; an assistant coach and the board do not", async () => {
    await saveProfile(u.coach, teamId);
    await saveProfile(u.director, teamId);
    for (const id of [u.assistant, u.board, u.admin]) {
      await expect(saveProfile(id, teamId)).rejects.toThrow(/head coach and the sporting director/);
    }
  });

  it("the head coach saves the categories; an assistant coach does not", async () => {
    const list = JSON.stringify([{ id: null, name: "Passningar", question: "", subcategories: [] }]);
    await asUser(db, u.coach, (q) => q("select save_categories($1, $2)", [teamId, list]));
    await expect(asUser(db, u.assistant, (q) => q("select save_categories($1, $2)", [teamId, list]))).rejects.toThrow(
      /head coach and the sporting director/,
    );
  });
});

describe("a club where nobody is head coach or sporting director", () => {
  it("lets its admins decide instead, and stops once someone holds the role", async () => {
    const owner = await createUser(db, "owner@example.test");
    const small = await asUser(
      db,
      owner,
      async (q) =>
        (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Liten', 'liten', $1) returning id", [owner])).rows[0].id,
      { commit: true },
    );
    await setRole(small, owner, "board");
    const team = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Dam') returning id", [small])).rows[0].id;

    await setMode(owner, team, "all");
    await saveProfile(owner, team);

    const coach = await createUser(db, "small-coach@example.test");
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [small, coach]);
    await setRole(small, coach, "head_coach");
    await expect(setMode(owner, team, "position")).rejects.toThrow(/head coach and the sporting director/);
    await setMode(coach, team, "position");
    expect(await modeOf(team)).toBe("position");
  });
});
