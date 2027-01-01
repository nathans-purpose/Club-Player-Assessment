import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Dynamiskt Hem (TJ, 2027-01-01): each person's answer, and their Hem per situation, are theirs alone.

const CLUB_A = "00000000-0000-4000-a000-000000000001";
const ADMIN_A = "00000000-0000-4000-b000-000000000001";
const LEADER_A1 = "00000000-0000-4000-b000-000000000002";
const SLOTS = JSON.stringify([{ card: "tactics", size: "tall" }]);

let db: Client;
let drop: () => Promise<void>;
let outsider: string;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ seed: true }));
  outsider = await createUser(db, "outsider@example.test", "Utanför");
});

afterAll(async () => {
  await drop?.();
});

describe("home_settings", () => {
  it("keeps a member's answer to the pop-up, and lets them change it", async () => {
    await asUser(
      db,
      LEADER_A1,
      async (q) => {
        await q("insert into home_settings (club_id, dynamic) values ($1, true)", [CLUB_A]);
        await q("update home_settings set dynamic = false where club_id = $1", [CLUB_A]);
      },
      { commit: true },
    );
    const mine = await asUser(db, LEADER_A1, (q) => q("select user_id, dynamic from home_settings"));
    expect(mine.rows).toEqual([{ user_id: LEADER_A1, dynamic: false }]);
  });

  it("hides the answer from everyone else, admins too, and refuses rows for others", async () => {
    const seen = await asUser(db, ADMIN_A, (q) => q("select * from home_settings"));
    expect(seen.rowCount).toBe(0);
    await expect(
      asUser(db, ADMIN_A, (q) => q("insert into home_settings (user_id, club_id, dynamic) values ($1, $2, true)", [LEADER_A1, CLUB_A])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asUser(db, outsider, (q) => q("insert into home_settings (club_id, dynamic) values ($1, true)", [CLUB_A])),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("home_layouts per situation", () => {
  it("takes a role's area with one situation after it, but nothing else", async () => {
    await asUser(db, LEADER_A1, (q) => q("insert into home_layouts (club_id, area, slots) values ($1, 'coaching-daybefore', $2)", [CLUB_A, SLOTS]), {
      commit: true,
    });
    const mine = await asUser(db, LEADER_A1, (q) => q("select area from home_layouts"));
    expect(mine.rows).toEqual([{ area: "coaching-daybefore" }]);
    await expect(
      asUser(db, LEADER_A1, (q) => q("insert into home_layouts (club_id, area, slots) values ($1, 'coaching-day-before', $2)", [CLUB_A, SLOTS])),
    ).rejects.toThrow(/check constraint/);
  });
});
