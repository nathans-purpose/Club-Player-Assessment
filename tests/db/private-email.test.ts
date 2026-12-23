import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES } from "../../lib/onboarding/defaults";
import { asUser, createTestDatabase, createUser } from "./helpers";

// A person's email address is only theirs to see; others see the chosen name.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
const users = {} as Record<"admin" | "leader" | "noName" | "invitee" | "outsider", string>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  users.admin = await createUser(db, "admin@example.test", "Anna Admin");
  users.leader = await createUser(db, "leader@example.test", "Leo Ledare");
  users.noName = await createUser(db, "noname@example.test", "noname@example.test");
  users.invitee = await createUser(db, "Invitee@Example.test", "Inbjuden");
  users.outsider = await createUser(db, "outsider@example.test", "Utomstående");

  clubId = await asUser(
    db,
    users.admin,
    async (q) =>
      (
        await q<{ id: string }>("select create_club($1, $2, $3, $4, $5, $6, $7, $8, $9) as id", [
          "Namnklubben",
          "namnklubben",
          "Herr A",
          11,
          false,
          "2026",
          DEFAULT_PHASES,
          JSON.stringify(DEFAULT_FORMATIONS[11].targets),
          JSON.stringify(DEFAULT_CATEGORIES),
        ])
      ).rows[0].id,
    { commit: true },
  );
  await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader'), ($1, $3, 'leader')", [
    clubId,
    users.leader,
    users.noName,
  ]);
});

afterAll(async () => {
  await drop?.();
});

describe("profiles", () => {
  it("have no email column, so no one can read another member's address", async () => {
    const { rows } = await db.query(
      "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'profiles'",
    );
    expect(rows.map((r) => r.column_name)).not.toContain("email");
    await expect(asUser(db, users.admin, (q) => q("select email from profiles"))).rejects.toThrow(/email/);
  });

  it("keep the sign-up name, but never an address used as a name", async () => {
    const { rows } = await db.query("select id, full_name from profiles where id = any($1)", [
      [users.leader, users.noName],
    ]);
    const byId = new Map(rows.map((r) => [r.id, r.full_name]));
    expect(byId.get(users.leader)).toBe("Leo Ledare");
    expect(byId.get(users.noName)).toBeNull();
  });

  it("let people set their own name but not someone else's", async () => {
    await asUser(db, users.noName, (q) => q("update profiles set full_name = 'Nora Namn' where id = $1", [users.noName]));
    const changed = await asUser(db, users.admin, async (q) =>
      (await q("update profiles set full_name = 'Hackad' where id = $1", [users.leader])).rowCount,
    );
    expect(changed).toBe(0);
  });

  it("refuse names that are email addresses, blank or too long", async () => {
    for (const name of ["nora@example.test", "", " Nora", "x".repeat(81)]) {
      await expect(
        asUser(db, users.noName, (q) => q("update profiles set full_name = $2 where id = $1", [users.noName, name])),
      ).rejects.toThrow(/profiles_full_name_check/);
    }
  });
});

describe("club_member_emails", () => {
  it("tells an admin which typed addresses are already members, and nothing more", async () => {
    const found = await asUser(db, users.admin, async (q) =>
      (
        await q<{ club_member_emails: string }>("select * from club_member_emails($1, $2)", [
          clubId,
          ["LEADER@example.test", "outsider@example.test", "someone@example.test"],
        ])
      ).rows.map((r) => r.club_member_emails),
    );
    expect(found).toEqual(["leader@example.test"]);
  });

  it("tells a leader nothing", async () => {
    const found = await asUser(db, users.leader, async (q) =>
      (await q("select * from club_member_emails($1, $2)", [clubId, ["admin@example.test"]])).rows,
    );
    expect(found).toEqual([]);
  });

  it("is not available to anonymous visitors", async () => {
    await expect(
      asUser(db, null, (q) => q("select * from club_member_emails($1, $2)", [clubId, ["admin@example.test"]])),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("email invites", () => {
  it("forget the address once accepted, and stay used up", async () => {
    const token = await asUser(
      db,
      users.admin,
      async (q) =>
        (
          await q<{ token: string }>(
            "insert into invites (club_id, email, role) values ($1, 'invitee@example.test', 'leader') returning token",
            [clubId],
          )
        ).rows[0].token,
      { commit: true },
    );
    // Before it's accepted, the admin who typed it still sees the address.
    const before = await asUser(db, users.admin, async (q) =>
      (await q("select email from invites where token = $1", [token])).rows,
    );
    expect(before).toEqual([{ email: "invitee@example.test" }]);

    await asUser(db, users.invitee, (q) => q("select accept_invite($1)", [token]), { commit: true });
    const after = (await db.query("select email, accepted_at from invites where token = $1", [token])).rows[0];
    expect(after.email).toBeNull();
    expect(after.accepted_at).not.toBeNull();

    // Nobody can use it again, and it shows as used to someone else.
    await expect(asUser(db, users.outsider, (q) => q("select accept_invite($1)", [token]))).rejects.toThrow(
      /already been used/,
    );
    const state = await asUser(db, users.outsider, async (q) =>
      (await q("select state from invite_preview($1)", [token])).rows[0].state,
    );
    expect(state).toBe("used");
  });
});
