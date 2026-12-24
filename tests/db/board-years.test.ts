import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Styrelsens verksamhetsår (supabase/migrations/20270111000000_board_years.sql):
// every wheel item and decision belongs to a board year; a new year starts by
// itself on its first day with everything open following along, or through
// the board's review, which decides decision by decision. Nothing is deleted.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
const u = {} as Record<"admin" | "board" | "sporting" | "leaver", string>;
// The tests run on the database's own date; the board's year starts in January here.
const Y = new Date().getUTCFullYear();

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
  u.board = await createUser(db, "board@example.test");
  u.sporting = await createUser(db, "sporting@example.test");
  u.leaver = await createUser(db, "leaver@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Årsklubben', 'arsklubben', $1) returning id", [u.admin])).rows[0].id,
    { commit: true },
  );
  for (const id of [u.board, u.sporting, u.leaver]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.admin, "head_coach");
  await setRole(u.board, "board");
  await setRole(u.sporting, "sporting_director");
  await setRole(u.leaver, "sporting_director");
});

afterAll(async () => {
  await drop?.();
});

const ensure = (user: string) =>
  asUser(db, user, async (q) => (await q<{ y: number }>("select ensure_board_year($1) as y", [clubId])).rows[0].y, { commit: true });

describe("board years", () => {
  it("a club's first year starts already gone through, and others than the board start nothing", async () => {
    expect(await ensure(u.admin)).toBeNull();
    expect((await db.query("select count(*)::int as n from board_years where club_id = $1", [clubId])).rows[0].n).toBe(0);
    expect(await ensure(u.board)).toBe(Y);
    expect((await db.query("select year, reviewed from board_years where club_id = $1", [clubId])).rows).toEqual([{ year: Y, reviewed: true }]);
  });

  it("new rows belong to the current year", async () => {
    await asUser(
      db,
      u.board,
      async (q) => {
        await q("insert into board_calendar_items (club_id, title, month, kind) values ($1, 'Årsmöte', 3, 'board')", [clubId]);
        const d = await q<{ year: number }>("insert into board_decisions (club_id, text) values ($1, 'Nytt beslut') returning year", [clubId]);
        expect(d.rows[0].year).toBe(Y);
      },
      { commit: true },
    );
  });

  it("a year that comes by itself carries the wheel and everything open along", async () => {
    // Make it look as if the club has only been through last year.
    await db.query("delete from board_decisions where club_id = $1", [clubId]);
    await db.query("delete from board_years where club_id = $1", [clubId]);
    await db.query("update board_calendar_items set year = $2 where club_id = $1", [clubId, Y - 1]);
    await db.query("insert into board_years (club_id, year, reviewed) values ($1, $2, true)", [clubId, Y - 1]);
    await db.query(
      `insert into board_decisions (club_id, year, text, status, owner_id) values
         ($1, $2, 'Öppet', 'in_progress', null), ($1, $2, 'Klart', 'done', null), ($1, $2, 'Ägaren slutade', 'not_started', $3)`,
      [clubId, Y - 1, u.leaver],
    );
    // The owner leaves the club; the decision must still be able to follow along.
    await db.query("delete from club_members where club_id = $1 and user_id = $2", [clubId, u.leaver]);

    expect(await ensure(u.board)).toBe(Y);
    expect((await db.query("select year, reviewed from board_years where club_id = $1 order by year", [clubId])).rows).toEqual([
      { year: Y - 1, reviewed: true },
      { year: Y, reviewed: false },
    ]);
    const decisions = await db.query("select text, year, carried_from from board_decisions where club_id = $1 order by text collate \"C\"", [clubId]);
    expect(decisions.rows).toEqual([
      { text: "Klart", year: Y - 1, carried_from: null },
      { text: "Ägaren slutade", year: Y, carried_from: Y - 1 },
      { text: "Öppet", year: Y, carried_from: Y - 1 },
    ]);
    expect((await db.query("select year from board_calendar_items where club_id = $1 order by year", [clubId])).rows).toEqual([
      { year: Y - 1 },
      { year: Y },
    ]);
  });

  it("the board's review decides each decision and gives the year its own wheel", async () => {
    const ids = Object.fromEntries(
      (await db.query<{ id: string; text: string }>("select id, text from board_decisions where club_id = $1", [clubId])).rows.map((r) => [r.text, r.id]),
    );
    // Only the board may do it.
    await expect(
      asUser(db, u.sporting, (q) => q("select start_board_year($1, $2::smallint, '[]'::jsonb, '[]'::jsonb)", [clubId, Y])),
    ).rejects.toThrow(/Not allowed/);
    await asUser(
      db,
      u.board,
      (q) =>
        q("select start_board_year($1, $2::smallint, $3::jsonb, $4::jsonb)", [
          clubId,
          Y,
          JSON.stringify([
            { id: ids["Öppet"], action: "carry", due_on: `${Y}-03-31` },
            { id: ids["Ägaren slutade"], action: "drop" },
          ]),
          JSON.stringify([
            { title: "Årsmöte", month: 3, day: 18, kind: "board" },
            { title: "Jubileum", month: 6, day: 12, kind: "board", note: "50 år" },
          ]),
        ]),
      { commit: true },
    );
    const decisions = await db.query("select text, year, carried_from, due_on::text, dropped_on is not null as dropped from board_decisions where club_id = $1 order by text collate \"C\"", [clubId]);
    expect(decisions.rows).toEqual([
      { text: "Klart", year: Y - 1, carried_from: null, due_on: null, dropped: false },
      // Dropped: back in its own year, marked.
      { text: "Ägaren slutade", year: Y - 1, carried_from: null, due_on: null, dropped: true },
      { text: "Öppet", year: Y, carried_from: Y - 1, due_on: `${Y}-03-31`, dropped: false },
    ]);
    expect((await db.query("select title, day from board_calendar_items where club_id = $1 and year = $2 order by month", [clubId, Y])).rows).toEqual([
      { title: "Årsmöte", day: 18 },
      { title: "Jubileum", day: 12 },
    ]);
    // Last year's wheel is untouched.
    expect((await db.query("select title from board_calendar_items where club_id = $1 and year = $2", [clubId, Y - 1])).rows).toEqual([{ title: "Årsmöte" }]);
    expect((await db.query("select reviewed from board_years where club_id = $1 and year = $2", [clubId, Y])).rows[0].reviewed).toBe(true);
    // Done once; again is refused until next year's review opens.
    const nextOpens = new Date(Date.UTC(Y, 11, 1)) <= new Date();
    const again = asUser(db, u.board, (q) => q("select start_board_year($1, $2::smallint, '[]'::jsonb, '[]'::jsonb)", [clubId, Y]));
    await expect(again).rejects.toThrow(/cannot be started/);
    const next = asUser(db, u.board, (q) => q("select start_board_year($1, $2::smallint, '[]'::jsonb, '[]'::jsonb)", [clubId, Y + 1]));
    if (nextOpens) await expect(next).resolves.toBeTruthy();
    else await expect(next).rejects.toThrow(/cannot be started/);
  });

  it("readers see the years but not how the goals went, and only the board sets the start month", async () => {
    await db.query(
      "insert into club_permissions (club_id, permission, staff_role_id) select $1, 'read_board', id from staff_roles where club_id = $1 and key = 'sporting_director'",
      [clubId],
    );
    await asUser(
      db,
      u.board,
      async (q) => {
        await q("insert into board_goal_reviews (club_id, year, text, outcome, next) values ($1, $2, 'Topp 3', 'reached', 'keep')", [clubId, Y - 1]);
        await q("select set_board_year_start($1, 7::smallint)", [clubId]);
      },
      { commit: true },
    );
    await asUser(db, u.sporting, async (q) => {
      expect(Number((await q("select count(*) as n from board_years")).rows[0].n)).toBeGreaterThan(0);
      expect((await q("select * from board_goal_reviews")).rowCount).toBe(0);
      await expect(q("select set_board_year_start($1, 1::smallint)", [clubId])).rejects.toThrow(/Not allowed/);
    });
    expect((await db.query("select board_year_start_month from clubs where id = $1", [clubId])).rows[0].board_year_start_month).toBe(7);
    // From July, a date in March belongs to the year that began the July before.
    expect((await db.query(`select board_year_of($1, '${Y}-03-01') as y`, [clubId])).rows[0].y).toBe(Y - 1);
    expect((await db.query(`select board_year_of($1, '${Y}-07-01') as y`, [clubId])).rows[0].y).toBe(Y);
    await expect(db.query("select carry_board_year($1, 2030::smallint)", [clubId]).then(() => asUser(db, u.board, (q) => q("select carry_board_year($1, 2030::smallint)", [clubId])))).rejects.toThrow(/permission denied/);
  });
});
