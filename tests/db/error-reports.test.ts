import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES } from "../../lib/onboarding/defaults";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Felanmälan: anyone signed in can send; only platform admins read it.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
const users = {} as Record<"platform" | "member" | "outsider", string>;

const submit = (
  q: Client["query"],
  { page = "/klubb/x/hem", message = "Spara gör ingenting", club = null as string | null, path = null as string | null } = {},
) =>
  q("select submit_error_report($1, $2, $3, $4, $5::jsonb, $6, $7) as id", [
    page,
    message,
    club,
    path,
    JSON.stringify([{ message: "TypeError: x is undefined", at: "2026-12-29T10:00:00Z" }]),
    "Test browser",
    "1440×900",
  ]);

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  users.platform = await createUser(db, "platform@example.test", "Plattform");
  users.member = await createUser(db, "member@example.test", "Medlem");
  users.outsider = await createUser(db, "outsider@example.test", "Utomstående");
  await db.query("insert into platform_admins (user_id) values ($1)", [users.platform]);
  clubId = await asUser(
    db,
    users.member,
    async (q) =>
      (
        await q(`select create_club($1, $2, $3, $4, $5, $6, $7, $8, $9) as id`, [
          "Fel IF",
          "fel-if",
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
});

afterAll(async () => {
  await drop?.();
});

describe("error reports", () => {
  it("lets a member send one, with their name and club kept", async () => {
    await asUser(db, users.member, (q) => submit(q, { club: clubId }), { commit: true });
    const { rows } = await db.query("select reporter_name, club_id, club_name, page, client_errors from error_reports");
    expect(rows).toEqual([
      expect.objectContaining({ reporter_name: "Medlem", club_id: clubId, club_name: "Fel IF", page: "/klubb/x/hem" }),
    ]);
    expect(rows[0].client_errors).toHaveLength(1);
  });

  it("does not let the sender, or anyone but platform admins, read reports", async () => {
    for (const user of [users.member, users.outsider]) {
      const n = await asUser(db, user, async (q) => (await q("select count(*)::int as n from error_reports")).rows[0].n);
      expect(n).toBe(0);
    }
    const n = await asUser(db, users.platform, async (q) => (await q("select count(*)::int as n from error_reports")).rows[0].n);
    expect(n).toBe(1);
  });

  it("drops a club the sender is not a member of", async () => {
    const id = await asUser(db, users.outsider, async (q) => {
      const { rows } = await submit(q, { club: clubId });
      await q("reset role");
      return (await q("select club_id, club_name from error_reports where id = $1", [rows[0].id])).rows[0];
    });
    expect(id).toEqual({ club_id: null, club_name: null });
  });

  it("refuses anonymous senders, direct inserts and other people's screenshot folders", async () => {
    await expect(asUser(db, null, (q) => submit(q))).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, users.member, (q) => q("insert into error_reports (page, message) values ('/', 'x')")),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(db, users.member, (q) => submit(q, { path: `${users.outsider}/${crypto.randomUUID()}.jpg` })),
    ).rejects.toThrow(/invalid_screenshot/);
    const ok = await asUser(db, users.member, async (q) => (await submit(q, { path: `${users.member}/${crypto.randomUUID()}.jpg` })).rows[0].id);
    expect(ok).toEqual(expect.any(String));
  });

  it("keeps only a path inside Regia as the page", async () => {
    const page = await asUser(db, users.member, async (q) => {
      const { rows } = await submit(q, { page: "javascript:alert(1)" });
      await q("reset role");
      return (await q("select page from error_reports where id = $1", [rows[0].id])).rows[0].page;
    });
    expect(page).toBe("/");
  });

  it("lets only platform admins mark and delete", async () => {
    const changed = await asUser(db, users.member, async (q) => (await q("update error_reports set handled_at = now()")).rowCount);
    expect(changed).toBe(0);
    const handled = await asUser(db, users.platform, async (q) => (await q("update error_reports set handled_at = now()")).rowCount);
    expect(handled).toBe(1);
    await expect(asUser(db, users.platform, (q) => q("update error_reports set message = 'x'"))).rejects.toThrow(/permission denied/);
    const deleted = await asUser(db, users.platform, async (q) => (await q("delete from error_reports")).rowCount);
    expect(deleted).toBe(1);
  });

  it("limits a person to 20 reports an hour", async () => {
    await expect(
      asUser(db, users.member, async (q) => {
        for (let i = 0; i < 21; i++) await submit(q);
      }),
    ).rejects.toThrow(/rate_limited/);
  });
});
