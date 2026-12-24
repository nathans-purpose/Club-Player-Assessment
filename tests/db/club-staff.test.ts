import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Personal: the club's staff list. The board writes it; roles the club lets
// read Styrelse may read it; the pay only the board ever reads. Being admin
// alone gives nothing, nor does being the club's Ekonom.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;
let staffId: string;

const u = {} as Record<"admin" | "board" | "sporting" | "finance" | "coach" | "leaver" | "outsider", string>;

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
  u.finance = await createUser(db, "finance@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.leaver = await createUser(db, "leaver@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await newClub(u.admin, "testklubb");
  for (const id of [u.board, u.sporting, u.finance, u.coach, u.leaver]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.admin, "head_coach");
  await setRole(clubId, u.board, "board");
  await setRole(clubId, u.sporting, "sporting_director");
  await setRole(clubId, u.finance, "finance");
  await setRole(clubId, u.coach, "head_coach");
  await setRole(clubId, u.leaver, "assistant_coach");
  await db.query("update profiles set full_name = 'Lena Lämnar' where id = $1", [u.leaver]);
  otherClubId = await newClub(u.outsider, "annan");
});

afterAll(async () => {
  await drop?.();
});

describe("club staff", () => {
  it("the board adds details for a member, a hand-added person and their pay", async () => {
    await asUser(
      db,
      u.board,
      async (q) => {
        staffId = (
          await q<{ id: string }>(
            `insert into club_staff (club_id, user_id, title, started_on, engagement) values ($1, $2, 'Huvudtränare A-laget', '2019-03-01', 'employed') returning id`,
            [clubId, u.coach],
          )
        ).rows[0].id;
        await q("insert into club_staff_pay (staff_id, club_id, amount, period) values ($1, $2, 32000, 'month')", [staffId, clubId]);
        const hand = await q<{ id: string }>(
          `insert into club_staff (club_id, name, staff_role_id, title, engagement)
           select $1, 'Kalle Materialare', id, 'Materialare', 'volunteer' from staff_roles where club_id = $1 and key = 'assistant_coach' returning id`,
          [clubId],
        );
        await q("insert into club_staff (club_id, user_id, started_on) values ($1, $2, '2024-01-01')", [clubId, u.leaver]);
        expect(hand.rows).toHaveLength(1);
        expect(await count(q, "club_staff")).toBe(3);
        expect(await count(q, "club_staff_pay")).toBe(1);
      },
      { commit: true },
    );
  });

  it("a member's name and role always come from their account", async () => {
    await asUser(db, u.board, async (q) => {
      await q("update club_staff set name = 'Annat namn' where id = $1", [staffId]);
      const row = (await q<{ name: string | null }>("select name from club_staff where id = $1", [staffId])).rows[0];
      expect(row.name).toBeNull();
    });
  });

  it("refuses people from another club, and a nameless hand-added row", async () => {
    await asUser(db, u.board, async (q) => {
      await expect(q("insert into club_staff (club_id, user_id) values ($1, $2)", [clubId, u.outsider])).rejects.toThrow(/Not a member/);
    });
    await asUser(db, u.board, async (q) => {
      await expect(q("insert into club_staff (club_id) values ($1)", [clubId])).rejects.toThrow();
    });
    const otherRole = (await db.query<{ id: string }>("select id from staff_roles where club_id = $1 limit 1", [otherClubId])).rows[0].id;
    await asUser(db, u.board, async (q) => {
      await expect(q("insert into club_staff (club_id, name, staff_role_id) values ($1, 'X', $2)", [clubId, otherRole])).rejects.toThrow(/another club/);
    });
  });

  it("nobody outside the board reads it, admin and Ekonom included", async () => {
    for (const user of [u.admin, u.coach, u.finance, u.sporting, u.outsider]) {
      await asUser(db, user, async (q) => {
        expect(await count(q, "club_staff")).toBe(0);
        expect(await count(q, "club_staff_pay")).toBe(0);
      });
    }
    await asUser(db, u.admin, async (q) => {
      await expect(q("insert into club_staff (club_id, name) values ($1, 'Smygare')", [clubId])).rejects.toThrow();
    });
  });

  it("a reader of Styrelse sees the list but never the pay, and cannot write", async () => {
    await db.query(
      "insert into club_permissions (club_id, permission, staff_role_id) select $1, 'read_board', id from staff_roles where club_id = $1 and key = 'sporting_director'",
      [clubId],
    );
    await asUser(db, u.sporting, async (q) => {
      expect(await count(q, "club_staff")).toBe(3);
      expect(await count(q, "club_staff_pay")).toBe(0);
      const updated = await q("update club_staff set title = 'x' where id = $1", [staffId]);
      expect(updated.rowCount).toBe(0);
    });
    await asUser(db, u.sporting, async (q) => {
      await expect(q("insert into club_staff_pay (staff_id, club_id, amount) values ($1, $2, 1)", [staffId, clubId])).rejects.toThrow();
    });
  });

  it("someone who leaves the club stays as former staff under their name", async () => {
    await db.query("delete from club_members where club_id = $1 and user_id = $2", [clubId, u.leaver]);
    const row = (
      await db.query<{ user_id: string | null; name: string; ended_on: string | null; role: string }>(
        `select s.user_id, s.name, s.ended_on, r.key as role from club_staff s join staff_roles r on r.id = s.staff_role_id
         where s.club_id = $1 and s.name = 'Lena Lämnar'`,
        [clubId],
      )
    ).rows[0];
    expect(row.user_id).toBeNull();
    expect(row.ended_on).not.toBeNull();
    expect(row.role).toBe("assistant_coach");
  });

  it("deleting the club takes the list and the pay with it", async () => {
    await db.query("delete from clubs where id = $1", [clubId]);
    expect(Number((await db.query("select count(*)::int as n from club_staff")).rows[0].n)).toBe(0);
    expect(Number((await db.query("select count(*)::int as n from club_staff_pay")).rows[0].n)).toBe(0);
  });
});
