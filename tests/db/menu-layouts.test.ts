import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Anpassa menyn (TJ, 2026-12-26): each person's own menu order is theirs alone.

const CLUB_A = "00000000-0000-4000-a000-000000000001";
const ADMIN_A = "00000000-0000-4000-b000-000000000001";
const LEADER_A1 = "00000000-0000-4000-b000-000000000002";

let db: Client;
let drop: () => Promise<void>;
let outsider: string;
const SECTIONS = JSON.stringify([{ name: "", items: ["home", "squad"] }, { name: "Laget", items: ["tactics"] }]);

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ seed: true }));
  outsider = await createUser(db, "outsider@example.test", "Utanför");
});

afterAll(async () => {
  await drop?.();
});

describe("menu_layouts", () => {
  it("lets a member save, change and remove their own menu", async () => {
    await asUser(
      db,
      LEADER_A1,
      async (q) => {
        await q("insert into menu_layouts (club_id, sections) values ($1, $2)", [CLUB_A, SECTIONS]);
        await q("update menu_layouts set sections = $2 where club_id = $1", [CLUB_A, JSON.stringify([{ name: "", items: ["match"] }])]);
      },
      { commit: true },
    );
    const mine = await asUser(db, LEADER_A1, (q) => q("select user_id, sections from menu_layouts"));
    expect(mine.rows).toEqual([{ user_id: LEADER_A1, sections: [{ name: "", items: ["match"] }] }]);
  });

  it("keeps one person's menu hidden and untouchable for everyone else, admins too", async () => {
    const seen = await asUser(db, ADMIN_A, (q) => q("select * from menu_layouts"));
    expect(seen.rowCount).toBe(0);
    await asUser(db, ADMIN_A, (q) => q("update menu_layouts set sections = '[]'::jsonb where user_id = $1", [LEADER_A1]), { commit: true });
    await asUser(db, ADMIN_A, (q) => q("delete from menu_layouts where user_id = $1", [LEADER_A1]), { commit: true });
    const still = await db.query("select sections from menu_layouts where user_id = $1", [LEADER_A1]);
    expect(still.rows[0].sections).toEqual([{ name: "", items: ["match"] }]);
  });

  it("refuses a row written for someone else, or in a club you are not in", async () => {
    await expect(
      asUser(db, ADMIN_A, (q) => q("insert into menu_layouts (user_id, club_id, sections) values ($1, $2, $3)", [LEADER_A1, CLUB_A, SECTIONS])),
    ).rejects.toThrow(/row-level security|duplicate key/);
    await expect(asUser(db, outsider, (q) => q("insert into menu_layouts (club_id, sections) values ($1, $2)", [CLUB_A, SECTIONS]))).rejects.toThrow(
      /row-level security/,
    );
  });

  it("keeps the hidden pages, an empty list by default", async () => {
    const row = await asUser(db, LEADER_A1, async (q) => {
      await q("update menu_layouts set hidden = '[\"datahub\"]'::jsonb where club_id = $1", [CLUB_A]);
      return q("select hidden from menu_layouts where club_id = $1", [CLUB_A]);
    });
    expect(row.rows[0].hidden).toEqual(["datahub"]);
    const fresh = await asUser(db, ADMIN_A, async (q) => {
      await q("insert into menu_layouts (club_id, sections) values ($1, $2)", [CLUB_A, SECTIONS]);
      return q("select hidden from menu_layouts where club_id = $1", [CLUB_A]);
    });
    expect(fresh.rows[0].hidden).toEqual([]);
    await expect(
      asUser(db, LEADER_A1, (q) => q("update menu_layouts set hidden = '{}'::jsonb where club_id = $1", [CLUB_A])),
    ).rejects.toThrow(/check constraint/);
  });

  it("checks the shape: a list of one to ten parts", async () => {
    await expect(asUser(db, ADMIN_A, (q) => q("insert into menu_layouts (club_id, sections) values ($1, '[]')", [CLUB_A]))).rejects.toThrow(
      /check constraint/,
    );
    await expect(asUser(db, ADMIN_A, (q) => q("insert into menu_layouts (club_id, sections) values ($1, '{}')", [CLUB_A]))).rejects.toThrow(
      /check constraint/,
    );
  });
});
