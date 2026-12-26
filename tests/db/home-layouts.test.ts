import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Anpassa Hem (TJ, 2026-12-26): each person's own Hem is theirs alone.

const CLUB_A = "00000000-0000-4000-a000-000000000001";
const ADMIN_A = "00000000-0000-4000-b000-000000000001";
const LEADER_A1 = "00000000-0000-4000-b000-000000000002";

let db: Client;
let drop: () => Promise<void>;
let outsider: string;
const SLOTS = JSON.stringify([{ card: "tactics", size: "tall" }, { card: "table", size: "small" }]);

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ seed: true }));
  outsider = await createUser(db, "outsider@example.test", "Utanför");
});

afterAll(async () => {
  await drop?.();
});

describe("home_layouts", () => {
  it("lets a member save, change and remove their own Hem", async () => {
    await asUser(
      db,
      LEADER_A1,
      async (q) => {
        await q("insert into home_layouts (club_id, area, slots) values ($1, 'coaching', $2)", [CLUB_A, SLOTS]);
        await q("update home_layouts set slots = $2 where club_id = $1 and area = 'coaching'", [CLUB_A, JSON.stringify([{ card: "match", size: "wide" }])]);
      },
      { commit: true },
    );
    const mine = await asUser(db, LEADER_A1, (q) => q("select user_id, slots from home_layouts"));
    expect(mine.rows).toEqual([{ user_id: LEADER_A1, slots: [{ card: "match", size: "wide" }] }]);
  });

  it("keeps one person's Hem hidden and untouchable for everyone else, admins too", async () => {
    const seen = await asUser(db, ADMIN_A, (q) => q("select * from home_layouts"));
    expect(seen.rowCount).toBe(0);
    await asUser(db, ADMIN_A, (q) => q("update home_layouts set slots = '[]'::jsonb where user_id = $1", [LEADER_A1]), { commit: true });
    await asUser(db, ADMIN_A, (q) => q("delete from home_layouts where user_id = $1", [LEADER_A1]), { commit: true });
    const still = await db.query("select slots from home_layouts where user_id = $1", [LEADER_A1]);
    expect(still.rows[0].slots).toEqual([{ card: "match", size: "wide" }]);
  });

  it("refuses a row written for someone else, or in a club you are not in", async () => {
    await expect(
      asUser(db, ADMIN_A, (q) => q("insert into home_layouts (user_id, club_id, area, slots) values ($1, $2, 'board', $3)", [LEADER_A1, CLUB_A, SLOTS])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asUser(db, outsider, (q) => q("insert into home_layouts (club_id, area, slots) values ($1, 'coaching', $2)", [CLUB_A, SLOTS])),
    ).rejects.toThrow(/row-level security/);
  });

  it("checks the shape: a list of one to six cards, and a plain area name", async () => {
    await expect(
      asUser(db, LEADER_A1, (q) => q("insert into home_layouts (club_id, area, slots) values ($1, 'board', '[]')", [CLUB_A])),
    ).rejects.toThrow(/check constraint/);
    await expect(
      asUser(db, LEADER_A1, (q) => q("insert into home_layouts (club_id, area, slots) values ($1, 'Board!', $2)", [CLUB_A, SLOTS])),
    ).rejects.toThrow(/check constraint/);
    await expect(
      asUser(db, LEADER_A1, (q) => q("insert into home_layouts (club_id, area, slots) values ($1, 'board', '{}')", [CLUB_A])),
    ).rejects.toThrow(/check constraint/);
  });
});
