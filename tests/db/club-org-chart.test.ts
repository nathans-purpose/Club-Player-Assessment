import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Organisation chart in Personal: the board builds a tree of groups and
// places the club's people in them. Read like Personal, written by the board.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;
let top: string;
let sporting: string;

const u = {} as Record<"admin" | "board" | "sporting" | "coach" | "leaver" | "outsider", string>;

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
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ($1, $1, $2) returning id", [slug, admin])).rows[0].id,
    { commit: true },
  );
}

const count = async (q: Client["query"], table: string) => Number((await q(`select count(*)::int as n from ${table}`)).rows[0].n);

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.board = await createUser(db, "board@example.test");
  u.sporting = await createUser(db, "sporting@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.leaver = await createUser(db, "leaver@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await newClub(u.admin, "testklubb");
  for (const id of [u.board, u.sporting, u.coach, u.leaver]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.admin, "head_coach");
  await setRole(clubId, u.board, "board");
  await setRole(clubId, u.sporting, "sporting_director");
  await setRole(clubId, u.coach, "head_coach");
  await setRole(clubId, u.leaver, "assistant_coach");
  otherClubId = await newClub(u.outsider, "annan");
});

afterAll(async () => {
  await drop?.();
});

describe("club org chart", () => {
  it("the board builds groups under each other and places members and hand-added people", async () => {
    await asUser(
      db,
      u.board,
      async (q) => {
        top = (await q<{ id: string }>("insert into club_org_units (club_id, name) values ($1, 'Styrelse') returning id", [clubId])).rows[0].id;
        sporting = (
          await q<{ id: string }>("insert into club_org_units (club_id, parent_id, name) values ($1, $2, 'Sportsligt') returning id", [clubId, top])
        ).rows[0].id;
        const hand = (await q<{ id: string }>("insert into club_staff (club_id, name) values ($1, 'Kalle Kassör') returning id", [clubId])).rows[0].id;
        await q("insert into club_org_members (club_id, unit_id, user_id, is_lead, title) values ($1, $2, $3, true, 'Ordförande')", [clubId, top, u.board]);
        await q("insert into club_org_members (club_id, unit_id, staff_id) values ($1, $2, $3)", [clubId, top, hand]);
        await q("insert into club_org_members (club_id, unit_id, user_id, is_lead) values ($1, $2, $3, true)", [clubId, sporting, u.sporting]);
        await q("insert into club_org_members (club_id, unit_id, user_id) values ($1, $2, $3), ($1, $2, $4)", [clubId, sporting, u.coach, u.leaver]);
        expect(await count(q, "club_org_units")).toBe(2);
        expect(await count(q, "club_org_members")).toBe(5);
      },
      { commit: true },
    );
  });

  it("one leader per group, no group under itself, nothing from another club", async () => {
    await asUser(db, u.board, async (q) => {
      await expect(q("insert into club_org_members (club_id, unit_id, user_id, is_lead) values ($1, $2, $3, true)", [clubId, top, u.coach])).rejects.toThrow();
    });
    await asUser(db, u.board, async (q) => {
      await expect(q("update club_org_units set parent_id = $1 where id = $2", [sporting, top])).rejects.toThrow(/under itself/);
    });
    await asUser(db, u.board, async (q) => {
      await expect(q("insert into club_org_members (club_id, unit_id, user_id) values ($1, $2, $3)", [clubId, top, u.outsider])).rejects.toThrow(/Not a member/);
    });
    const otherUnit = (await db.query<{ id: string }>("insert into club_org_units (club_id, name) values ($1, 'X') returning id", [otherClubId])).rows[0].id;
    await asUser(db, u.board, async (q) => {
      await expect(q("insert into club_org_units (club_id, parent_id, name) values ($1, $2, 'Y')", [clubId, otherUnit])).rejects.toThrow(/another club/);
    });
  });

  it("a group can hang under one person in the group above, and only someone in that group", async () => {
    await asUser(db, u.board, async (q) => {
      const chair = (await q<{ id: string }>("select id from club_org_members where unit_id = $1 and is_lead", [top])).rows[0].id;
      await q("update club_org_units set parent_member_id = $1 where id = $2", [chair, sporting]);
      const coach = (await q<{ id: string }>("select id from club_org_members where unit_id = $1 and user_id = $2", [sporting, u.coach])).rows[0].id;
      await expect(q("update club_org_units set parent_member_id = $1 where id = $2", [coach, sporting])).rejects.toThrow(/not in the group above/);
    });
  });

  it("only readers of Styrelse see it, and only the board writes", async () => {
    for (const user of [u.admin, u.coach, u.sporting, u.outsider]) {
      await asUser(db, user, async (q) => {
        expect(await count(q, "club_org_units where club_id = '" + clubId + "'")).toBe(0);
        expect(await count(q, "club_org_members")).toBe(0);
      });
    }
    await db.query(
      "insert into club_permissions (club_id, permission, staff_role_id) select $1, 'read_board', id from staff_roles where club_id = $1 and key = 'sporting_director'",
      [clubId],
    );
    await asUser(db, u.sporting, async (q) => {
      expect(await count(q, "club_org_units")).toBe(2);
      expect(await count(q, "club_org_members")).toBe(5);
      const updated = await q("update club_org_units set name = 'x' where id = $1", [top]);
      expect(updated.rowCount).toBe(0);
    });
    await asUser(db, u.admin, async (q) => {
      await expect(q("insert into club_org_units (club_id, name) values ($1, 'Smyg')", [clubId])).rejects.toThrow();
    });
  });

  it("someone who leaves the club leaves the chart; removing a group removes those under it", async () => {
    await db.query("delete from club_members where club_id = $1 and user_id = $2", [clubId, u.leaver]);
    expect(Number((await db.query("select count(*)::int as n from club_org_members where user_id = $1", [u.leaver])).rows[0].n)).toBe(0);
    await asUser(db, u.board, async (q) => {
      await q("delete from club_org_units where id = $1", [top]);
      expect(await count(q, "club_org_units")).toBe(0);
      expect(await count(q, "club_org_members")).toBe(0);
    });
  });
});
