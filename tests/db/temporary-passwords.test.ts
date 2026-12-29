import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES } from "../../lib/onboarding/defaults";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Invitations with a temporary password instead of a link (TJ, 2026-12-29):
// open invitations are taken when the person opens Regia, but only once they
// have chosen their own password; account_states is for the server only.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
const u = {} as Record<"admin" | "fresh" | "pending" | "contact" | "other", string>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ clubSignupOpen: false }));
  u.admin = await createUser(db, "admin@example.test", "Admin");
  u.fresh = await createUser(db, "fresh@example.test", "Ny ledare");
  u.pending = await createUser(db, "pending@example.test", "Väntar");
  u.contact = await createUser(db, "kontakt@example.test", "Kontakt");
  u.other = await createUser(db, "other@example.test", "Annan");
  await db.query(
    `update auth.users set raw_app_meta_data = jsonb_build_object('temp_password_until', now() + interval '7 days', 'temp_password_by', $2::text)
     where id = $1`,
    [u.pending, u.admin],
  );
  await db.query("insert into platform_admins (user_id, role) values ($1, 'superadmin')", [u.admin]);
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (
        await q(`select create_club($1, $2, $3, $4, $5, $6, $7, $8, $9) as id`, [
          "Lösen IF",
          "losen-if",
          "Herr A",
          11,
          false,
          "2027",
          DEFAULT_PHASES,
          JSON.stringify(DEFAULT_FORMATIONS[11].targets),
          JSON.stringify(DEFAULT_CATEGORIES),
        ])
      ).rows[0].id,
    { commit: true },
  );
  await asUser(
    db,
    u.admin,
    async (q) => {
      await q("insert into invites (club_id, email, role) values ($1, 'FRESH@example.test', 'leader'), ($1, 'pending@example.test', 'admin')", [clubId]);
      await q(
        "insert into platform_club_invites (club_name, contact_name, email, created_by) values ('Nya BK', 'Kontakt', 'kontakt@example.test', $1)",
        [u.admin],
      );
    },
    { commit: true },
  );
});

afterAll(async () => {
  await drop?.();
});

const isMember = async (user: string) =>
  (await db.query("select role from club_members where club_id = $1 and user_id = $2", [clubId, user])).rows[0]?.role;

describe("accept_my_invites", () => {
  it("takes the open invitations to the signed-in address, whatever its case", async () => {
    const n = await asUser(db, u.fresh, async (q) => (await q("select accept_my_invites() as n")).rows[0].n, { commit: true });
    expect(n).toBe(1);
    expect(await isMember(u.fresh)).toBe("leader");
    // Used up: a second call takes nothing.
    expect(await asUser(db, u.fresh, async (q) => (await q("select accept_my_invites() as n")).rows[0].n)).toBe(0);
  });

  it("waits while the account still has its temporary password", async () => {
    const n = await asUser(db, u.pending, async (q) => (await q("select accept_my_invites() as n")).rows[0].n, { commit: true });
    expect(n).toBe(0);
    expect(await isMember(u.pending)).toBeUndefined();
    await db.query("update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"temp_password_until\": null}' where id = $1", [u.pending]);
    await asUser(db, u.pending, (q) => q("select accept_my_invites()"), { commit: true });
    expect(await isMember(u.pending)).toBe("admin");
  });

  it("gives others nothing", async () => {
    expect(await asUser(db, u.other, async (q) => (await q("select accept_my_invites() as n")).rows[0].n)).toBe(0);
    expect(await isMember(u.other)).toBeUndefined();
    await expect(asUser(db, null, (q) => q("select accept_my_invites()"))).rejects.toThrow(/permission denied/);
  });
});

describe("claim_my_club_invite", () => {
  it("takes Regia's invitation to start a club, and lets the person create one", async () => {
    expect(await asUser(db, u.other, async (q) => (await q("select claim_my_club_invite() as c")).rows[0].c)).toBeNull();
    const club = await asUser(db, u.contact, async (q) => (await q("select claim_my_club_invite() as c")).rows[0].c, {
      commit: true,
    });
    expect(club).toBe("Nya BK");
    expect(await asUser(db, u.contact, async (q) => (await q("select can_create_club() as ok")).rows[0].ok)).toBe(true);
    // Asking again keeps pointing at the same club until it exists.
    expect(await asUser(db, u.contact, async (q) => (await q("select claim_my_club_invite() as c")).rows[0].c)).toBe("Nya BK");
  });
});

describe("account_states", () => {
  it("is closed to signed-in users and visitors", async () => {
    await expect(asUser(db, u.admin, (q) => q("select * from account_states(array['fresh@example.test'])"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(asUser(db, null, (q) => q("select * from account_states(array['fresh@example.test'])"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("tells the server which addresses have accounts and who made a temporary password", async () => {
    await db.query("update auth.users set raw_app_meta_data = jsonb_build_object('temp_password_until', now() + interval '1 day', 'temp_password_by', $2::text) where id = $1", [u.other, u.admin]);
    await db.query("begin; set local role service_role");
    try {
      const { rows } = await db.query(
        "select email, state, invited_by from account_states(array['Fresh@example.test', 'other@example.test', 'ingen@example.test']) order by email",
      );
      expect(rows).toEqual([
        { email: "fresh@example.test", state: "active", invited_by: null },
        { email: "other@example.test", state: "pending", invited_by: u.admin },
      ]);
    } finally {
      await db.query("rollback");
    }
  });
});
