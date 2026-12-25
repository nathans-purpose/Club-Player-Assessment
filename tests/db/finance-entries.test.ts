import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Ekonomi's entries during the year (TJ, 2026-12-24): the board and the
// Ekonom add them; nobody else reads or writes them, not even an admin or a
// role that may read Styrelse. An entry belongs to a row of the same club,
// and a row with entries cannot be removed.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;
let lineId: string;
let otherLineId: string;

const u = {} as Record<"admin" | "board" | "ekonom" | "sporting" | "outsider", string>;

async function setRole(club: string, userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [club, userId, key],
  );
}

async function newClub(admin: string, slug: string) {
  return asUser(
    db,
    admin,
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ($1, $1, $2) returning id", [slug, admin])).rows[0].id,
    { commit: true },
  );
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  for (const key of ["admin", "board", "ekonom", "sporting", "outsider"] as const) u[key] = await createUser(db, `${key}@example.test`);
  clubId = await newClub(u.admin, "kassaklubb");
  for (const id of [u.board, u.ekonom, u.sporting]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.admin, "head_coach");
  await setRole(clubId, u.board, "board");
  await setRole(clubId, u.ekonom, "finance");
  await setRole(clubId, u.sporting, "sporting_director");
  // The club lets the sporting director read Styrelse: still no finances.
  await db.query(
    "insert into club_permissions (club_id, permission, staff_role_id) select $1, 'read_board', id from staff_roles where club_id = $1 and key = 'sporting_director'",
    [clubId],
  );
  lineId = (
    await db.query<{ id: string }>(
      "insert into board_budget_lines (club_id, year, kind, name, budget, actual) values ($1, 2027, 'income', 'Sponsorer', 100000, 20000) returning id",
      [clubId],
    )
  ).rows[0].id;
  otherClubId = await newClub(u.outsider, "annanklubb");
  await setRole(otherClubId, u.outsider, "board");
  otherLineId = (
    await db.query<{ id: string }>(
      "insert into board_budget_lines (club_id, year, kind, name, budget) values ($1, 2027, 'expense', 'Material', 5000) returning id",
      [otherClubId],
    )
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const add = (who: string, club: string, line: string, receipt: string | null = null) =>
  asUser(db, who, (q) =>
    q(
      `insert into board_finance_entries (club_id, line_id, entry_date, amount, description, receipt_path, receipt_type)
       values ($1, $2, '2027-03-01', 15000, 'Ny sponsor: Byggfirman', $3, $4)`,
      [club, line, receipt, receipt ? "image/jpeg" : null],
    ),
  );

describe("finance entries", () => {
  it("the board and the Ekonom add entries", async () => {
    expect((await add(u.board, clubId, lineId, `${clubId}/2027/a.jpg`)).rowCount).toBe(1);
    expect((await add(u.ekonom, clubId, lineId)).rowCount).toBe(1);
    // One kept for the removal test below.
    await db.query("insert into board_finance_entries (club_id, line_id, amount, description) values ($1, $2, 5000, 'Kiosk')", [clubId, lineId]);
  });

  it("an admin outside the board, a reader of Styrelse and another club cannot", async () => {
    for (const who of [u.admin, u.sporting, u.outsider]) await expect(add(who, clubId, lineId)).rejects.toThrow(/row-level security/);
    for (const who of [u.admin, u.sporting, u.outsider]) {
      const rows = await asUser(db, who, (q) => q("select id from board_finance_entries"));
      expect(rows.rowCount).toBe(0);
    }
  });

  it("an entry must belong to a row of its own club, and a receipt to the club's folder", async () => {
    await expect(add(u.board, clubId, otherLineId)).rejects.toThrow(/foreign key/);
    await expect(add(u.board, clubId, lineId, `${otherClubId}/2027/a.jpg`)).rejects.toThrow(/check constraint/);
  });

  it("a row with entries cannot be removed", async () => {
    await expect(asUser(db, u.board, (q) => q("delete from board_budget_lines where id = $1", [lineId]))).rejects.toThrow(/foreign key/);
  });
});

// Sponsorer (TJ, 2026-12-25): the same people keep the sponsor agreements, and
// a payment can name a sponsor of its own club only.
describe("sponsors", () => {
  const addSponsor = (who: string, club: string) =>
    asUser(
      db,
      who,
      async (q) =>
        (await q<{ id: string }>("insert into board_sponsors (club_id, name, yearly_amount) values ($1, 'Byggfirman', 30000) returning id", [club])).rows[0].id,
      {
        commit: true,
      },
    );

  it("the board and the Ekonom keep them, nobody else sees them", async () => {
    const sponsor = await addSponsor(u.ekonom, clubId);
    expect(sponsor).toBeTruthy();
    for (const who of [u.admin, u.sporting, u.outsider]) {
      await expect(addSponsor(who, clubId)).rejects.toThrow(/row-level security/);
      expect((await asUser(db, who, (q) => q("select id from board_sponsors where club_id = $1", [clubId]))).rowCount).toBe(0);
    }
  });

  it("a payment names a sponsor of its own club, and keeps its money when the sponsor goes", async () => {
    const own = await addSponsor(u.board, clubId);
    const other = await addSponsor(u.outsider, otherClubId);
    const pay = (sponsor: string) =>
      asUser(
        db,
        u.board,
        (q) =>
          q<{ id: string }>(
            "insert into board_finance_entries (club_id, line_id, amount, description, sponsor_id) values ($1, $2, 10000, 'Byggfirman del 1', $3) returning id",
            [clubId, lineId, sponsor],
          ),
        { commit: true },
      );
    await expect(pay(other)).rejects.toThrow(/foreign key/);
    const entry = (await pay(own)).rows[0].id;
    await asUser(db, u.board, (q) => q("delete from board_sponsors where id = $1", [own]), { commit: true });
    const { rows } = await db.query("select sponsor_id, club_id from board_finance_entries where id = $1", [entry]);
    expect(rows[0]).toEqual({ sponsor_id: null, club_id: clubId });
  });

  it("the year's opening balance is kept with the budget year", async () => {
    await asUser(db, u.ekonom, (q) => q("insert into board_budget_years (club_id, year, opening_balance) values ($1, 2027, 42000)", [clubId]), {
      commit: true,
    });
    await expect(
      asUser(db, u.sporting, (q) => q("update board_budget_years set opening_balance = 0 where club_id = $1 returning year", [clubId])).then((r) => r.rowCount),
    ).resolves.toBe(0);
  });
});

// Återkommande (TJ, 2026-12-25): the same people keep the plans; a payment is
// booked once, and the entries keep their money when the plan goes.
describe("recurring payments", () => {
  const addPlan = (who: string, club: string, extra = "") =>
    asUser(
      db,
      who,
      async (q) =>
        (
          await q<{ id: string }>(
            `insert into board_finance_plans (club_id, kind, line_name, description, every_unit, every_count, first_date, ${extra ? "parts, times" : "amount"})
             values ($1, 'expense', 'Planhyra', 'Konstgräset', 'month', 3, '2027-01-15', ${extra || "2500"}) returning id`,
            [club],
          )
        ).rows[0].id,
      { commit: true },
    );

  it("the board and the Ekonom keep them, nobody else sees them", async () => {
    expect(await addPlan(u.ekonom, clubId)).toBeTruthy();
    for (const who of [u.admin, u.sporting, u.outsider]) {
      await expect(addPlan(who, clubId)).rejects.toThrow(/row-level security/);
      expect((await asUser(db, who, (q) => q("select id from board_finance_plans where club_id = $1", [clubId]))).rowCount).toBe(0);
    }
  });

  it("a total in parts says how many parts it has", async () => {
    expect(await addPlan(u.board, clubId, "'{5000,2500,2500}', 3")).toBeTruthy();
    await expect(addPlan(u.board, clubId, "'{5000,2500}', 3")).rejects.toThrow(/check constraint/);
  });

  it("books each payment once, of its own club's plan, and keeps the money when the plan goes", async () => {
    const plan = await addPlan(u.board, clubId);
    const other = await addPlan(u.ekonom, clubId);
    const book = (planId: string, index: number) =>
      asUser(
        db,
        u.board,
        (q) =>
          q<{ id: string }>(
            "insert into board_finance_entries (club_id, line_id, amount, description, plan_id, plan_index) values ($1, $2, 2500, 'Konstgräset', $3, $4) returning id",
            [clubId, lineId, planId, index],
          ),
        { commit: true },
      );
    const entry = (await book(plan, 0)).rows[0].id;
    await expect(book(plan, 0)).rejects.toThrow(/duplicate key/);
    expect((await book(other, 0)).rows[0].id).toBeTruthy();
    await asUser(db, u.board, (q) => q("delete from board_finance_plans where id = $1", [plan]), { commit: true });
    const { rows } = await db.query("select plan_id, amount from board_finance_entries where id = $1", [entry]);
    expect(rows[0]).toEqual({ plan_id: null, amount: "2500" });
  });
});

describe("deleting the club", () => {
  it("tells an admin outside the board that there are receipts, and nobody else", async () => {
    await db.query(
      "insert into board_finance_entries (club_id, line_id, amount, description, receipt_path, receipt_type) values ($1, $2, 900, 'Bollar', $3, 'application/pdf')",
      [clubId, lineId, `${clubId}/2027/b.pdf`],
    );
    const ask = (who: string) => asUser(db, who, async (q) => (await q<{ ok: boolean }>("select club_has_finance_receipts($1) as ok", [clubId])).rows[0].ok);
    expect(await ask(u.admin)).toBe(true);
    expect(await ask(u.sporting)).toBe(false);
    expect(await ask(u.outsider)).toBe(false);
  });
});
