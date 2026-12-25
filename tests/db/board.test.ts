import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Styrelse: meetings, decisions, the year wheel and the finances belong to the
// board. Admins may let other roles read (club_permissions 'read_board'), but
// readers never see board-only lines or the finances, and being admin alone
// gives no access.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;
let meetingId: string;

const u = {} as Record<"admin" | "board" | "board2" | "sporting" | "coach" | "outsider", string>;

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
  u.board = await createUser(db, "board@example.test");
  u.board2 = await createUser(db, "board2@example.test");
  u.sporting = await createUser(db, "sporting@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await newClub(u.admin, "testklubb");
  for (const id of [u.board, u.board2, u.sporting, u.coach]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.admin, "head_coach");
  await setRole(clubId, u.board, "board");
  await setRole(clubId, u.board2, "board");
  await setRole(clubId, u.sporting, "sporting_director");
  await setRole(clubId, u.coach, "head_coach");
  otherClubId = await newClub(u.outsider, "annan");
  await setRole(otherClubId, u.outsider, "board");
});

afterAll(async () => {
  await drop?.();
});

const count = async (q: Client["query"], table: string) => Number((await q(`select count(*)::int as n from ${table}`)).rows[0].n);

describe("board", () => {
  it("the board writes a meeting with an agenda and decisions", async () => {
    await asUser(
      db,
      u.board,
      async (q) => {
        meetingId = (
          await q<{ id: string }>("insert into board_meetings (club_id, held_on, place) values ($1, '2026-12-10', 'Klubbstugan') returning id", [clubId])
        ).rows[0].id;
        const items = await q<{ id: string }>(
          `insert into board_agenda_items (meeting_id, position, title, notes, board_only)
           values ($1, 1, 'Ekonomi', 'I fas med budgeten.', false), ($1, 2, 'Personalfråga', 'Hemligt.', true) returning id`,
          [meetingId],
        );
        await q(
          `insert into board_decisions (club_id, meeting_id, agenda_item_id, text, owner_id, due_on, board_only)
           values ($1, $2, $3, 'Budget 2027 tas fram', $4, '2027-01-14', false),
                  ($1, $2, $5, 'Samtal med ledaren', $6, null, true)`,
          [clubId, meetingId, items.rows[0].id, u.sporting, items.rows[1].id, u.board2],
        );
        await q("insert into board_calendar_items (club_id, title, month, day, kind) values ($1, 'Årsmöte', 3, 11, 'board'), ($1, 'Budget klar', 1, 31, 'finance')", [clubId]);
        await q(
          "insert into board_budget_lines (club_id, year, kind, name, budget, actual) values ($1, 2026, 'income', 'Sponsorer', 150000, 120000)",
          [clubId],
        );
        await q("insert into board_budget_years (club_id, year, actual_through) values ($1, 2026, 11)", [clubId]);
      },
      { commit: true },
    );
  });

  it("a meeting has a type, a chair and a secretary, and points carry an on-screen guide", async () => {
    await asUser(db, u.board, async (q) => {
      const m = (
        await q<{ id: string; kind: string }>(
          "insert into board_meetings (club_id, held_on, kind, chair, secretary) values ($1, '2027-03-11', 'annual', 'Anna', 'Omar') returning id, kind",
          [clubId],
        )
      ).rows[0];
      expect(m.kind).toBe("annual");
      await q("insert into board_agenda_items (meeting_id, title, guide) values ($1, 'Val', 'Valberedningen föreslår namnen.')", [m.id]);
      await expect(q("insert into board_meetings (club_id, held_on, kind) values ($1, '2027-03-11', 'party')", [clubId])).rejects.toThrow();
    });
    // Meetings from before the types are board meetings.
    expect((await db.query("select kind from board_meetings where id = $1", [meetingId])).rows[0].kind).toBe("board");
  });

  it("other members, admins included, see nothing until they are given reading rights", async () => {
    for (const user of [u.admin, u.sporting, u.coach, u.outsider]) {
      await asUser(db, user, async (q) => {
        for (const t of ["board_meetings", "board_agenda_items", "board_decisions", "board_calendar_items", "board_budget_lines", "board_budget_years"]) {
          expect(await count(q, t), `${t} for ${user}`).toBe(0);
        }
      });
    }
  });

  it("a reader sees what is not board-only, never the finances, and cannot write", async () => {
    await asUser(
      db,
      u.admin,
      async (q) => {
        await q(
          "insert into club_permissions (club_id, permission, staff_role_id) select $1, 'read_board', id from staff_roles where club_id = $1 and key = 'sporting_director'",
          [clubId],
        );
      },
      { commit: true },
    );
    await asUser(db, u.sporting, async (q) => {
      expect(await count(q, "board_meetings")).toBe(1);
      expect((await q("select title from board_agenda_items")).rows).toEqual([{ title: "Ekonomi" }]);
      expect((await q("select text from board_decisions")).rows).toEqual([{ text: "Budget 2027 tas fram" }]);
      expect((await q("select title from board_calendar_items")).rows).toEqual([{ title: "Årsmöte" }]);
      expect(await count(q, "board_budget_lines")).toBe(0);
      expect(await count(q, "board_budget_years")).toBe(0);
      const updated = await q("update board_agenda_items set notes = 'Ändrat' returning id");
      expect(updated.rowCount).toBe(0);
    });
    await asUser(db, u.sporting, async (q) => {
      await expect(q("insert into board_meetings (club_id, held_on) values ($1, '2027-01-14')", [clubId])).rejects.toThrow();
    });
    // The admin role alone still reads nothing.
    await asUser(db, u.admin, async (q) => expect(await count(q, "board_meetings")).toBe(0));
  });

  it("the owner of a decision may move it along, others may not", async () => {
    const id = (await db.query<{ id: string }>("select id from board_decisions where text = 'Budget 2027 tas fram'")).rows[0].id;
    await asUser(db, u.coach, async (q) => {
      await expect(q("select set_board_decision_status($1, 'done')", [id])).rejects.toThrow(/Not allowed/);
    });
    await asUser(db, u.sporting, async (q) => {
      await q("select set_board_decision_status($1, 'done')", [id]);
      expect((await q("select status, done_on is not null as done from board_decisions where id = $1", [id])).rows).toEqual([
        { status: "done", done: true },
      ]);
    });
  });

  it("a decision's owner must be in the club, and its meeting must be the club's", async () => {
    await asUser(db, u.board, async (q) => {
      await expect(
        q("insert into board_decisions (club_id, text, owner_id) values ($1, 'X', $2)", [clubId, u.outsider]),
      ).rejects.toThrow(/Owner is not a member/);
    });
    await asUser(db, u.outsider, async (q) => {
      await expect(
        q("insert into board_decisions (club_id, meeting_id, text) values ($1, $2, 'X')", [otherClubId, meetingId]),
      ).rejects.toThrow(/another club/);
    });
  });

  it("the board of another club sees nothing of this one", async () => {
    await asUser(db, u.outsider, async (q) => {
      for (const t of ["board_meetings", "board_decisions", "board_budget_lines"]) expect(await count(q, t)).toBe(0);
    });
  });
});

describe("meeting reminders", () => {
  it("go to the ticked roles only, and tell a role without access that it may not open the meeting", async () => {
    const roles = (
      await db.query<{ key: string; id: string }>("select key, id from staff_roles where club_id = $1 and key in ('board', 'head_coach')", [clubId])
    ).rows;
    const roleId = (key: string) => roles.find((r) => r.key === key)!.id;
    await asUser(
      db,
      u.board,
      (q) =>
        q(
          `insert into board_meetings (club_id, title, held_on, starts_at, remind_minutes, remind_role_ids)
           values ($1, 'Påminnelsemöte', current_date, '19:00', 15, $2)`,
          [clubId, [roleId("board"), roleId("head_coach")]],
        ),
      { commit: true },
    );
    const mine = (user: string) =>
      asUser(db, user, async (q) => (await q<{ title: string; can_open: boolean }>("select title, can_open from my_meeting_reminders($1)", [clubId])).rows);
    expect(await mine(u.board)).toEqual([{ title: "Påminnelsemöte", can_open: true }]);
    expect(await mine(u.coach)).toEqual([{ title: "Påminnelsemöte", can_open: false }]);
    expect(await mine(u.sporting)).toEqual([]);
    expect(await mine(u.outsider)).toEqual([]);
  });
});
