import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Rensa notiser (TJ, 2026-12-29): the notices a person removed are theirs alone.

const CLUB_A = "00000000-0000-4000-a000-000000000001";
const ADMIN_A = "00000000-0000-4000-b000-000000000001";
const LEADER_A1 = "00000000-0000-4000-b000-000000000002";

let db: Client;
let drop: () => Promise<void>;
let outsider: string;
const INSERT = "insert into notice_dismissals (club_id, notice_key, notice_count, notice_text) values ($1, $2, $3, $4)";

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ seed: true }));
  outsider = await createUser(db, "outsider@example.test", "Utanför");
});

afterAll(async () => {
  await drop?.();
});

describe("notice_dismissals", () => {
  it("lets a member remove notices, change and bring them back", async () => {
    await asUser(
      db,
      LEADER_A1,
      async (q) => {
        await q(INSERT, [CLUB_A, "assess", 5, "Du har 5 spelare kvar att bedöma."]);
        await q(INSERT, [CLUB_A, "availability", null, "1 spelare är inte spelbara."]);
        await q("update notice_dismissals set notice_count = 4 where club_id = $1 and notice_key = 'assess'", [CLUB_A]);
      },
      { commit: true },
    );
    const mine = await asUser(db, LEADER_A1, (q) => q("select user_id, notice_key, notice_count from notice_dismissals order by notice_key"));
    expect(mine.rows).toEqual([
      { user_id: LEADER_A1, notice_key: "assess", notice_count: 4 },
      { user_id: LEADER_A1, notice_key: "availability", notice_count: null },
    ]);
    const gone = await asUser(db, LEADER_A1, async (q) => {
      await q("delete from notice_dismissals where club_id = $1", [CLUB_A]);
      return q("select * from notice_dismissals");
    });
    expect(gone.rowCount).toBe(0);
  });

  it("keeps one person's removed notices hidden and untouchable for everyone else, admins too", async () => {
    const seen = await asUser(db, ADMIN_A, (q) => q("select * from notice_dismissals"));
    expect(seen.rowCount).toBe(0);
    await asUser(db, ADMIN_A, (q) => q("delete from notice_dismissals where user_id = $1", [LEADER_A1]), { commit: true });
    await asUser(db, ADMIN_A, (q) => q("update notice_dismissals set notice_count = 0 where user_id = $1", [LEADER_A1]), { commit: true });
    const still = await db.query("select notice_count from notice_dismissals where user_id = $1 and notice_key = 'assess'", [LEADER_A1]);
    expect(still.rows).toEqual([{ notice_count: 4 }]);
  });

  it("refuses a row written for someone else, or in a club you are not in", async () => {
    await expect(
      asUser(db, ADMIN_A, (q) =>
        q("insert into notice_dismissals (user_id, club_id, notice_key, notice_text) values ($1, $2, 'targets', 'x')", [LEADER_A1, CLUB_A]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(asUser(db, outsider, (q) => q(INSERT, [CLUB_A, "assess", 1, "x"]))).rejects.toThrow(/row-level security/);
  });

  it("checks the shape", async () => {
    await expect(asUser(db, ADMIN_A, (q) => q(INSERT, [CLUB_A, "", 1, "x"]))).rejects.toThrow(/check constraint/);
    await expect(asUser(db, ADMIN_A, (q) => q(INSERT, [CLUB_A, "assess", -1, "x"]))).rejects.toThrow(/check constraint/);
  });
});
