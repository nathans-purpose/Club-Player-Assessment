import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES } from "../../lib/onboarding/defaults";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Meddelanden från Regia: administrators write to any person, the person
// answers while the case is open, and only the two sides read it.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let conversation: string;
const u = {} as Record<"admin" | "admin2" | "coach" | "colleague" | "outsider", string>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test", "Tove Admin");
  u.admin2 = await createUser(db, "admin2@example.test", "Kim Admin");
  u.coach = await createUser(db, "coach@example.test", "Sara Tränare");
  u.colleague = await createUser(db, "colleague@example.test", "Ali Kollega");
  u.outsider = await createUser(db, "outsider@example.test", "Utan Klubb");
  await db.query("insert into platform_admins (user_id, role) values ($1, 'superadmin'), ($2, 'admin')", [u.admin, u.admin2]);
  clubId = await asUser(
    db,
    u.coach,
    async (q) =>
      (
        await q(`select create_club($1, $2, $3, $4, $5, $6, $7, $8, $9) as id`, [
          "Hagaby BK",
          "hagaby-bk",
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
  await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, u.colleague]);
});

afterAll(async () => {
  await drop?.();
});

const read = (user: string, sql: string, params: unknown[] = []) => asUser(db, user, async (q) => (await q(sql, params)).rows);

describe("finding people", () => {
  it("lists everyone with an account by name and club, never by address, for administrators only", async () => {
    const rows = await read(u.admin, "select * from platform_people('hagaby')");
    expect(rows.map((r) => r.full_name).sort()).toEqual(["Ali Kollega", "Sara Tränare"]);
    expect(rows[0].clubs).toEqual(["Hagaby BK"]);
    expect(Object.keys(rows[0])).not.toContain("email");
    expect((await read(u.admin, "select * from platform_people('utan')")).map((r) => r.full_name)).toEqual(["Utan Klubb"]);
    expect(await read(u.coach, "select * from platform_people('')")).toEqual([]);
  });
});

describe("conversations", () => {
  it("lets only an administrator start one", async () => {
    await expect(
      asUser(db, u.coach, (q) => q("select start_support_conversation($1, 'Hej', 'Fråga')", [u.colleague])),
    ).rejects.toThrow(/not_allowed/);
    conversation = await asUser(
      db,
      u.admin,
      async (q) =>
        (await q("select start_support_conversation($1, 'Om din felanmälan', 'Hej Sara! Vi har rättat felet.') as id", [u.coach]))
          .rows[0].id,
      { commit: true },
    );
    const [c] = await read(u.coach, "select user_unread, assigned_to from support_conversations");
    expect(c.user_unread).toBe(true);
    expect(c.assigned_to).toBe(u.admin);
    const [m] = await read(u.coach, "select from_admin, author_name from support_messages");
    expect(m).toEqual({ from_admin: true, author_name: "Tove Admin" });
  });

  it("is read only by the person and administrators", async () => {
    expect(await read(u.coach, "select id from support_conversations")).toHaveLength(1);
    expect(await read(u.admin2, "select id from support_conversations")).toHaveLength(1);
    expect(await read(u.colleague, "select id from support_conversations")).toHaveLength(0);
    expect(await read(u.colleague, "select id from support_messages")).toHaveLength(0);
    expect(await read(u.outsider, "select id from support_messages")).toHaveLength(0);
  });

  it("lets the person answer, and marks it new for the administrators", async () => {
    await asUser(db, u.coach, (q) => q("select send_support_message($1, 'Tack!')", [conversation]), { commit: true });
    const [c] = await read(u.admin, "select admin_unread, user_unread from support_conversations");
    expect(c).toEqual({ admin_unread: true, user_unread: true });
    await asUser(db, u.coach, (q) => q("select mark_support_conversation_read($1)", [conversation]), { commit: true });
    await asUser(db, u.admin2, (q) => q("select mark_support_conversation_read($1)", [conversation]), { commit: true });
    expect((await read(u.admin, "select admin_unread, user_unread from support_conversations"))[0]).toEqual({
      admin_unread: false,
      user_unread: false,
    });
    await expect(
      asUser(db, u.colleague, (q) => q("select send_support_message($1, 'Jag med')", [conversation])),
    ).rejects.toThrow(/not_allowed/);
  });

  it("can't be written to directly", async () => {
    await expect(
      asUser(db, u.coach, (q) =>
        q("insert into support_messages (conversation_id, from_admin, body) values ($1, true, 'Falsk')", [conversation]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, u.coach, (q) => q("update support_conversations set closed_at = null")),
    ).rejects.toThrow(/permission denied/);
  });

  it("stops answers once closed, until it is opened again", async () => {
    await expect(asUser(db, u.coach, (q) => q("select set_support_conversation_closed($1, true)", [conversation]))).rejects.toThrow(
      /not_allowed/,
    );
    await asUser(db, u.admin2, (q) => q("select set_support_conversation_closed($1, true)", [conversation]), { commit: true });
    await expect(asUser(db, u.coach, (q) => q("select send_support_message($1, 'En sak till')", [conversation]))).rejects.toThrow(
      /closed/,
    );
    expect(await read(u.coach, "select id from support_messages")).toHaveLength(2);
    expect((await read(u.coach, "select user_unread from support_conversations"))[0].user_unread).toBe(true);
    await asUser(db, u.admin, (q) => q("select set_support_conversation_closed($1, false)", [conversation]), { commit: true });
    await asUser(db, u.coach, (q) => q("select send_support_message($1, 'En sak till')", [conversation]), { commit: true });
  });

  it("logs starting and closing for the administrators", async () => {
    const lines = await read(u.admin2, "select action, actor_name from platform_audit_log where subject_type = 'conversation' order by at");
    expect(lines.map((l) => l.action)).toEqual(["conversation.started", "conversation.closed", "conversation.reopened"]);
    expect(await read(u.coach, "select id from platform_audit_log")).toHaveLength(0);
  });

  it("can only be given to an administrator", async () => {
    await expect(
      asUser(db, u.admin, (q) => q("update support_conversations set assigned_to = $1 where id = $2", [u.coach, conversation])),
    ).rejects.toThrow(/not_an_admin/);
    await asUser(db, u.admin, (q) => q("update support_conversations set assigned_to = $1 where id = $2", [u.admin2, conversation]));
  });
});

describe("requests from the website", () => {
  it("finds the account behind a request without giving the address", async () => {
    await db.query("select submit_contact_request('Sara', 'COACH@example.test', 'Hagaby BK', 'Vi vill testa')");
    await db.query("select submit_contact_request('Ny', 'ny@example.test', 'Annan IF', 'Hej')");
    const rows = await read(u.admin, "select * from platform_request_accounts()");
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBe(u.coach);
    expect(await read(u.coach, "select * from platform_request_accounts()")).toEqual([]);
  });
});
