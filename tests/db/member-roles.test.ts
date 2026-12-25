import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// More than one role per person (TJ, 2026-12-25): a member keeps a main role
// and may hold further roles. Rights are the sum of all roles; only admins
// hand roles out, and admin alone still opens nothing of the board's.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;
let teamId: string;

const u = {} as Record<"admin" | "coach" | "plain" | "outsider", string>;

const roleId = async (club: string, key: string) =>
  (await db.query<{ id: string }>("select id from staff_roles where club_id = $1 and key = $2", [club, key])).rows[0].id;

async function setMain(userId: string, key: string) {
  await db.query("update club_members set staff_role_id = $3 where club_id = $1 and user_id = $2", [clubId, userId, await roleId(clubId, key)]);
}

const asIs = <T,>(userId: string, fn: (q: Client["query"]) => Promise<T>) => asUser(db, userId, fn);
const bool = async (q: Client["query"], sql: string, params: unknown[] = []) => Boolean((await q(sql, params)).rows[0].ok);

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.plain = await createUser(db, "plain@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin])).rows[0].id,
    { commit: true },
  );
  otherClubId = await asUser(
    db,
    u.outsider,
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id", [u.outsider])).rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.plain]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setMain(u.admin, "marketing");
  await setMain(u.coach, "head_coach");
  await setMain(u.plain, "assistant_coach");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

describe("further roles", () => {
  it("only admins hand out further roles, and only the club's own", async () => {
    const board = await roleId(clubId, "board");
    const otherBoard = await roleId(otherClubId, "board");
    await expect(
      asIs(u.coach, (q) => q("insert into club_member_roles (club_id, user_id, staff_role_id) values ($1, $2, $3)", [clubId, u.coach, board])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asIs(u.admin, (q) => q("insert into club_member_roles (club_id, user_id, staff_role_id) values ($1, $2, $3)", [clubId, u.coach, otherBoard])),
    ).rejects.toThrow(/foreign key/);
    await expect(
      asIs(u.outsider, (q) => q("insert into club_member_roles (club_id, user_id, staff_role_id) values ($1, $2, $3)", [clubId, u.coach, board])),
    ).rejects.toThrow(/row-level security/);
  });

  it("the head coach who is also on the board gets the board's rights on top of the coach's", async () => {
    const before = await asIs(u.coach, (q) => bool(q, "select public.is_board($1) as ok", [clubId]));
    expect(before).toBe(false);
    const board = await roleId(clubId, "board");
    await asUser(db, u.admin, (q) => q("insert into club_member_roles (club_id, user_id, staff_role_id) values ($1, $2, $3)", [clubId, u.coach, board]), {
      commit: true,
    });
    await asIs(u.coach, async (q) => {
      expect(await bool(q, "select public.is_board($1) as ok", [clubId])).toBe(true);
      expect(await bool(q, "select public.can_manage_finance($1) as ok", [clubId])).toBe(true);
      // Still a coach: writes match evaluations and the game part of the identity.
      expect(await bool(q, "select public.can_write_matches($1) as ok", [clubId])).toBe(true);
      expect(await bool(q, "select public.can_write_part($1, 'game') as ok", [clubId])).toBe(true);
      expect(await bool(q, "select public.can_write_part($1, 'goals') as ok", [clubId])).toBe(true);
      expect(Number((await q("select count(*) as n from public.my_staff_role($1)", [clubId])).rows[0].n)).toBe(2);
      // Writes a board meeting.
      await q("insert into board_meetings (club_id, held_on) values ($1, '2026-12-10')", [clubId]);
      // May keep a goal to level 1, the board's level, though the main role is level 3.
      await q("insert into playing_idea_notes (team_id, part, body, max_level) values ($1, 'goals', 'Topp 3', 1)", [teamId]);
    });
  });

  it("an admin who is not on the board still reads none of the board's hidden goals", async () => {
    await asUser(
      db,
      u.coach,
      async (q) => q("insert into playing_idea_notes (team_id, part, body, max_level) values ($1, 'goals', 'Hemligt mål', 1)", [teamId]),
      { commit: true },
    );
    await asIs(u.admin, async (q) => {
      expect(await bool(q, "select public.is_board($1) as ok", [clubId])).toBe(false);
      expect(Number((await q("select count(*) as n from playing_idea_notes where body = 'Hemligt mål'")).rows[0].n)).toBe(0);
    });
    await asIs(u.plain, async (q) => {
      expect(Number((await q("select count(*) as n from playing_idea_notes where body = 'Hemligt mål'")).rows[0].n)).toBe(0);
    });
  });

  it("the club's people see who holds which roles; outsiders don't", async () => {
    expect(await asIs(u.plain, async (q) => Number((await q("select count(*) as n from club_member_roles where club_id = $1", [clubId])).rows[0].n))).toBe(1);
    expect(await asIs(u.outsider, async (q) => Number((await q("select count(*) as n from club_member_roles where club_id = $1", [clubId])).rows[0].n))).toBe(0);
  });

  it("a further role counts as a holder, so the admin no longer stands in for that part", async () => {
    // Nobody had the board role before the coach got it as a further role.
    expect(await asIs(u.admin, (q) => bool(q, "select public.part_has_holder($1, 'goals') as ok", [clubId]))).toBe(true);
    expect(await asIs(u.admin, (q) => bool(q, "select public.is_part_stand_in($1, 'goals') as ok", [clubId]))).toBe(false);
  });

  it("the main role is never stored twice, and a further role that becomes main leaves the list", async () => {
    const head = await roleId(clubId, "head_coach");
    const board = await roleId(clubId, "board");
    await asUser(
      db,
      u.admin,
      async (q) => {
        await q("insert into club_member_roles (club_id, user_id, staff_role_id) values ($1, $2, $3)", [clubId, u.coach, head]);
        expect(Number((await q("select count(*) as n from club_member_roles where user_id = $1 and staff_role_id = $2", [u.coach, head])).rows[0].n)).toBe(0);
        await q("update club_members set staff_role_id = $3 where club_id = $1 and user_id = $2", [clubId, u.coach, board]);
        expect(Number((await q("select count(*) as n from club_member_roles where user_id = $1", [u.coach])).rows[0].n)).toBe(0);
      },
    );
  });

  it("taking a further role away takes its rights away, and leaving the club takes the roles along", async () => {
    await asUser(db, u.admin, async (q) => {
      await q("delete from club_member_roles where club_id = $1 and user_id = $2", [clubId, u.coach]);
      expect(await asIsInside(q, u.coach, "select public.is_board($1) as ok")).toBe(false);
    });
    await asUser(db, u.admin, async (q) => {
      await q("delete from club_members where club_id = $1 and user_id = $2", [clubId, u.coach]);
      expect(Number((await q("select count(*) as n from club_member_roles where club_id = $1", [clubId])).rows[0].n)).toBe(0);
    });
  });
});

// Switches the signed-in user inside a running transaction.
async function asIsInside(q: Client["query"], userId: string, sql: string) {
  await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
  return Boolean((await q(sql, [clubId])).rows[0].ok);
}
