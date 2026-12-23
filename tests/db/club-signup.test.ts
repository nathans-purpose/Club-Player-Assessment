import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES } from "../../lib/onboarding/defaults";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Clubs by invitation (sign-up closed) and the start page's contact form.

let db: Client;
let drop: () => Promise<void>;
const users = {} as Record<"platform" | "visitor" | "invitee", string>;

const createClubSql = `select create_club($1, $2, $3, $4, $5, $6, $7, $8, $9) as id`;
const params = (name: string) => [
  name,
  name.toLowerCase().replace(/\s+/g, "-"),
  "Herr A",
  11,
  false,
  "2027",
  DEFAULT_PHASES,
  JSON.stringify(DEFAULT_FORMATIONS[11].targets),
  JSON.stringify(DEFAULT_CATEGORIES),
];

const submit = (q: Client["query"], email: string, message = "Vi vill gärna testa.") =>
  q("select submit_contact_request($1, $2, $3, $4)", ["Anna Andersson", email, "Exempel IF", message]);

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ clubSignupOpen: false }));
  users.platform = await createUser(db, "platform@example.test", "Plattform");
  users.visitor = await createUser(db, "visitor@example.test", "Besökare");
  users.invitee = await createUser(db, "invitee@example.test", "Inbjuden");
  await db.query("insert into platform_admins (user_id) values ($1)", [users.platform]);
});

afterAll(async () => {
  await drop?.();
});

describe("creating clubs while sign-up is closed", () => {
  it("lets a platform admin create a club", async () => {
    const id = await asUser(db, users.platform, async (q) => (await q(createClubSql, params("Plattform IF"))).rows[0].id);
    expect(id).toEqual(expect.any(String));
  });

  it("stops everyone else, through create_club and directly", async () => {
    await expect(asUser(db, users.visitor, (q) => q(createClubSql, params("Egen IF")))).rejects.toThrow(
      /row-level security/,
    );
    await expect(
      asUser(db, users.visitor, (q) =>
        q("insert into clubs (name, slug, created_by) values ('Egen IF', 'egen-if', $1)", [users.visitor]),
      ),
    ).rejects.toThrow(/row-level security/);
    expect(await asUser(db, users.visitor, async (q) => (await q("select can_create_club() as ok")).rows[0].ok)).toBe(
      false,
    );
  });

  it("does not let anyone make themselves platform admin or open sign-up", async () => {
    await expect(
      asUser(db, users.visitor, (q) => q("insert into platform_admins (user_id) values ($1)", [users.visitor])),
    ).rejects.toThrow(/permission denied/);
    const updated = await asUser(db, users.visitor, async (q) =>
      (await q("update platform_settings set club_signup_open = true returning id")).rowCount,
    );
    expect(updated).toBe(0);
  });

  it("still lets invited people join a club the platform admin made", async () => {
    const clubId = await asUser(
      db,
      users.platform,
      async (q) => (await q(createClubSql, params("Inbjudan IF"))).rows[0].id as string,
      { commit: true },
    );
    const token = await asUser(
      db,
      users.platform,
      async (q) =>
        (
          await q(
            "insert into invites (club_id, role) values ($1, 'leader') returning token",
            [clubId],
          )
        ).rows[0].token as string,
      { commit: true },
    );
    await asUser(db, users.invitee, (q) => q("select accept_invite($1)", [token]), { commit: true });
    const role = await asUser(
      db,
      users.invitee,
      async (q) => (await q("select role from club_members where club_id = $1 and user_id = $2", [clubId, users.invitee])).rows[0]?.role,
    );
    expect(role).toBe("leader");
  });

  it("opens to everyone with one switch", async () => {
    await asUser(db, users.platform, (q) => q("update platform_settings set club_signup_open = true"), {
      commit: true,
    });
    const id = await asUser(db, users.visitor, async (q) => (await q(createClubSql, params("Oppen IF"))).rows[0].id);
    expect(id).toEqual(expect.any(String));
    await asUser(db, users.platform, (q) => q("update platform_settings set club_signup_open = false"), {
      commit: true,
    });
  });
});

describe("contact requests", () => {
  it("can be sent by anyone, signed in or not", async () => {
    await asUser(db, null, (q) => submit(q, "Anna@Example.test"), { commit: true });
    await asUser(db, users.visitor, (q) => submit(q, "visitor@example.test"), { commit: true });
  });

  it("are read only by platform admins", async () => {
    const count = (userId: string | null) =>
      asUser(db, userId, async (q) => (await q("select count(*)::int as n from contact_requests")).rows[0].n);
    await expect(count(null)).rejects.toThrow(/permission denied/);
    expect(await count(users.visitor)).toBe(0);
    expect(await count(users.platform)).toBe(2);
    const emails = await asUser(db, users.platform, async (q) =>
      (await q("select email from contact_requests order by email")).rows.map((r) => r.email),
    );
    expect(emails).toEqual(["anna@example.test", "visitor@example.test"]);
  });

  it("cannot be written directly or changed by others", async () => {
    await expect(
      asUser(db, null, (q) =>
        q("insert into contact_requests (name, email, club, message) values ('x', 'x@y.se', 'x', 'x')"),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, users.visitor, (q) =>
        q("insert into contact_requests (name, email, club, message) values ('x', 'x@y.se', 'x', 'x')"),
      ),
    ).rejects.toThrow(/permission denied/);
    const changed = await asUser(db, users.visitor, async (q) =>
      (await q("update contact_requests set handled_at = now()")).rowCount,
    );
    expect(changed).toBe(0);
  });

  it("can be marked handled and deleted by a platform admin", async () => {
    const result = await asUser(db, users.platform, async (q) => {
      const handled = (await q("update contact_requests set handled_at = now() where email = 'anna@example.test'"))
        .rowCount;
      const deleted = (await q("delete from contact_requests where email = 'anna@example.test'")).rowCount;
      return { handled, deleted };
    });
    expect(result).toEqual({ handled: 1, deleted: 1 });
  });

  it("rejects bad input and limits each address to three a day", async () => {
    await expect(asUser(db, null, (q) => submit(q, "inte-en-adress"))).rejects.toThrow(/check constraint/);
    await expect(asUser(db, null, (q) => submit(q, "long@example.test", "x".repeat(2001)))).rejects.toThrow(
      /check constraint/,
    );
    await asUser(
      db,
      null,
      async (q) => {
        for (let i = 0; i < 3; i++) await submit(q, "flood@example.test");
      },
      { commit: true },
    );
    await expect(asUser(db, null, (q) => submit(q, "FLOOD@example.test"))).rejects.toThrow(/rate_limited/);
  });
});
