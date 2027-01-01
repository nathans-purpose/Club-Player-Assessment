import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES } from "../../lib/onboarding/defaults";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Deleting one's own account (TJ, 2027-01-01): what blocks it, what is
// forgotten, and that deleting the club an invitation created does not send
// the person straight back into Kom igång.

let db: Client;
let drop: () => Promise<void>;
const u = {} as Record<"regia" | "regia2" | "admin" | "leader" | "invited", string>;

async function createClub(user: string, name: string) {
  return asUser(
    db,
    user,
    async (q) =>
      (
        await q(`select create_club($1, $2, $3, $4, $5, $6, $7, $8, $9) as id`, [
          name,
          name.toLowerCase().replace(/\s+/g, "-"),
          "Herr A",
          11,
          false,
          "2027",
          DEFAULT_PHASES,
          JSON.stringify(DEFAULT_FORMATIONS[11].targets),
          JSON.stringify(DEFAULT_CATEGORIES),
        ])
      ).rows[0].id as string,
    { commit: true },
  );
}

const blockers = (user: string) =>
  asUser(db, user, async (q) => (await q("select kind, club_name from account_deletion_blockers()")).rows);
const claim = (user: string) => asUser(db, user, async (q) => (await q("select claim_my_club_invite() as c")).rows[0].c, { commit: true });

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ clubSignupOpen: false }));
  u.regia = await createUser(db, "regia@example.test", "Regia Admin");
  u.regia2 = await createUser(db, "regia2@example.test", "Regia Två");
  u.admin = await createUser(db, "admin@example.test", "Klubb Admin");
  u.leader = await createUser(db, "leader@example.test", "Lisa Ledare");
  u.invited = await createUser(db, "invited@example.test", "Inbjuden");
  await db.query("insert into platform_admins (user_id) values ($1)", [u.regia]);
});

afterAll(async () => {
  await drop?.();
});

describe("account_deletion_blockers", () => {
  it("names clubs where the person is the only admin, and Regia's last administrator", async () => {
    const clubId = await createClub(u.regia, "Admin IF");
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'admin'), ($1, $3, 'leader')", [
      clubId,
      u.admin,
      u.leader,
    ]);
    // Two admins: neither is blocked by the club.
    expect(await blockers(u.admin)).toEqual([]);
    expect(await blockers(u.leader)).toEqual([]);
    expect(await blockers(u.regia)).toEqual([{ kind: "last_platform_admin", club_name: null }]);

    await db.query("delete from club_members where club_id = $1 and user_id = $2", [clubId, u.regia]);
    expect(await blockers(u.admin)).toEqual([{ kind: "sole_admin", club_name: "Admin IF" }]);
    await db.query("insert into platform_admins (user_id) values ($1)", [u.regia2]);
    expect(await blockers(u.regia)).toEqual([]);
  });

  it("is closed to visitors", async () => {
    await expect(asUser(db, null, (q) => q("select * from account_deletion_blockers()"))).rejects.toThrow(/permission denied/);
  });
});

describe("forget_deleted_account", () => {
  it("removes the account with its name and address everywhere they were copied", async () => {
    const { rows } = await db.query("select club_id from club_members where user_id = $1", [u.leader]);
    const clubId = rows[0].club_id;
    await db.query("insert into club_staff (club_id, user_id, title) values ($1, $2, 'Materialare')", [clubId, u.leader]);
    await db.query(
      "insert into error_reports (reporter_id, reporter_name, page, message) values ($1, 'Lisa Ledare', '/', 'Knappen gör inget')",
      [u.leader],
    );
    await db.query(
      "insert into contact_requests (name, email, club, message) values ('Lisa', 'LEADER@example.test', 'Admin IF', 'Hej')",
    );
    await db.query("insert into invites (club_id, email, role) values ($1, 'leader@example.test', 'leader')", [clubId]);

    await db.query("delete from auth.users where id = $1", [u.leader]);

    const count = async (sql: string, params: unknown[] = []) => Number((await db.query(sql, params)).rows[0].n);
    expect(await count("select count(*) as n from profiles where id = $1", [u.leader])).toBe(0);
    expect(await count("select count(*) as n from club_members where user_id = $1", [u.leader])).toBe(0);
    expect(await count("select count(*) as n from error_reports where reporter_name = 'Lisa Ledare'")).toBe(0);
    expect(await count("select count(*) as n from contact_requests where lower(email) = 'leader@example.test'")).toBe(0);
    expect(await count("select count(*) as n from invites where email = 'leader@example.test'")).toBe(0);
    expect(await count("select count(*) as n from club_staff where name = 'Lisa Ledare' or title = 'Materialare'")).toBe(0);
  });
});

describe("a deleted club from Regia's invitation", () => {
  it("lets the person create a new club without sending them back to Kom igång", async () => {
    await asUser(
      db,
      u.regia,
      (q) =>
        q("insert into platform_club_invites (club_name, contact_name, email, created_by) values ('Test FC', 'Inbjuden', 'invited@example.test', $1)", [
          u.regia,
        ]),
      { commit: true },
    );
    expect(await claim(u.invited)).toBe("Test FC");
    const clubId = await createClub(u.invited, "Test FC");
    expect(await claim(u.invited)).toBeNull();

    await db.query("delete from clubs where id = $1", [clubId]);
    // Not thrown back into Kom igång ...
    expect(await claim(u.invited)).toBeNull();
    // ... but free to create one new club, which uses the invitation again.
    expect(await asUser(db, u.invited, async (q) => (await q("select can_create_club() as ok")).rows[0].ok)).toBe(true);
    const second = await createClub(u.invited, "Nya Test FC");
    const { rows } = await db.query("select club_id, club_removed_at from platform_club_invites where accepted_by = $1", [u.invited]);
    expect(rows).toEqual([{ club_id: second, club_removed_at: null }]);
    expect(await asUser(db, u.invited, async (q) => (await q("select can_create_club() as ok")).rows[0].ok)).toBe(false);
  });
});
