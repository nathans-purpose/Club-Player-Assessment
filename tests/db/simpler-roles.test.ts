import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Fewer roles (TJ, 2026-12-24): a club made before the change keeps its people,
// who move to Hjälptränare or Rekryteringsteam (Medicinskt ansvarig stays), and gets Ekonom and Marknadsansvarig.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let customRoleId: string;
const u = {} as Record<"admin" | "gk" | "fitness" | "medical" | "analyst" | "scout" | "ekonom" | "marketing", string>;

const roleOf = async (userId: string) =>
  (
    await db.query<{ key: string | null; name: string }>(
      "select r.key, r.name from club_members m join staff_roles r on r.id = m.staff_role_id where m.club_id = $1 and m.user_id = $2",
      [clubId, userId],
    )
  ).rows[0];

async function setRole(userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubId, userId, key],
  );
}

beforeAll(async () => {
  let applyRest: () => Promise<void>;
  ({ db, drop, applyRest } = await createTestDatabase({ stopBefore: "20270105000000_simpler_roles.sql" }));
  for (const key of Object.keys({ admin: 1, gk: 1, fitness: 1, medical: 1, analyst: 1, scout: 1, ekonom: 1, marketing: 1 }) as (keyof typeof u)[]) {
    u[key] = await createUser(db, `${key}@example.test`);
  }
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Gamla klubben', 'gamla', $1) returning id", [u.admin])).rows[0]
        .id,
    { commit: true },
  );
  for (const id of [u.gk, u.fitness, u.medical, u.analyst, u.scout, u.ekonom, u.marketing]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.gk, "goalkeeper_coach");
  await setRole(u.fitness, "fitness_coach");
  await setRole(u.medical, "medical");
  await setRole(u.analyst, "analyst");
  await setRole(u.scout, "scout");
  // The club let the fitness coach confirm the squad, and renamed its scout.
  await db.query(
    "insert into club_permissions (club_id, permission, staff_role_id) select $1, 'confirm_squad', id from staff_roles where club_id = $1 and key = 'fitness_coach'",
    [clubId],
  );
  await db.query("update staff_roles set name = 'Talangscout' where club_id = $1 and key = 'scout'", [clubId]);
  customRoleId = (
    await db.query<{ id: string }>(
      "insert into staff_roles (club_id, name, level, area) values ($1, 'Fysioterapeut', 3, 'medical') returning id",
      [clubId],
    )
  ).rows[0].id;
  await db.query(
    "insert into invites (club_id, email, role, staff_role_id, created_by) values ($1, 'ny@example.test', 'leader', (select id from staff_roles where club_id = $1 and key = 'analyst'), $2)",
    [clubId, u.admin],
  );

  await applyRest();

  await setRole(u.ekonom, "finance");
  await setRole(u.marketing, "marketing");
});

afterAll(async () => {
  await drop?.();
});

describe("moving to fewer roles", () => {
  it("leaves the club with the eight built-in roles plus its own", async () => {
    const { rows } = await db.query("select key, name, area from staff_roles where club_id = $1 order by sort_order, name", [clubId]);
    expect(rows.map((r) => r.key)).toEqual([
      null,
      "board",
      "sporting_director",
      "recruitment",
      "head_coach",
      "assistant_coach",
      "medical",
      "finance",
      "marketing",
    ]);
    expect(rows.find((r) => r.key === "assistant_coach").name).toBe("Hjälptränare");
    expect(rows.find((r) => r.key === "finance").name).toBe("Ekonom");
    expect(rows.find((r) => r.key === "marketing").name).toBe("Marknadsansvarig");
  });

  it("moves goalkeeper and fitness coaches to Hjälptränare, analysts and scouts to the recruitment team", async () => {
    for (const id of [u.gk, u.fitness]) expect((await roleOf(id)).key).toBe("assistant_coach");
    expect((await roleOf(u.medical)).key).toBe("medical");
    for (const id of [u.analyst, u.scout]) expect((await roleOf(id)).key).toBe("recruitment");
    // A name the club chose is kept.
    expect((await roleOf(u.scout)).name).toBe("Talangscout");
  });

  it("keeps a role the club made itself, under the merged area", async () => {
    const { rows } = await db.query("select name, area from staff_roles where id = $1", [customRoleId]);
    expect(rows[0]).toEqual({ name: "Fysioterapeut", area: "medical" });
  });

  it("carries invites and permissions over", async () => {
    const invite = await db.query("select r.key from invites i join staff_roles r on r.id = i.staff_role_id where i.club_id = $1", [clubId]);
    expect(invite.rows.map((r) => r.key)).toEqual(["recruitment"]);
    const perms = await db.query(
      "select r.key from club_permissions p join staff_roles r on r.id = p.staff_role_id where p.club_id = $1 and p.permission = 'confirm_squad' order by r.key",
      [clubId],
    );
    expect(perms.rows.map((r) => r.key)).toEqual(["assistant_coach", "head_coach", "sporting_director"]);
  });

  it("lets the recruitment team read the physical profile, as the analyst did", async () => {
    const { rows } = await db.query(
      "select v.part from visibility_rules v join staff_roles r on r.id = v.staff_role_id where v.club_id = $1 and r.key = 'recruitment' order by v.part",
      [clubId],
    );
    expect(rows.map((r) => r.part)).toEqual(["game", "physical", "squad"]);
  });
});

describe("Ekonom and Marknadsansvarig", () => {
  const addLine = (who: string) =>
    asUser(db, who, (q) =>
      q("insert into board_budget_lines (club_id, year, kind, name, budget) values ($1, 2027, 'income', 'Medlemsavgifter', 100000)", [clubId]),
    );

  it("the Ekonom keeps the budget; marketing and admins without a board seat cannot", async () => {
    expect((await addLine(u.ekonom)).rowCount).toBe(1);
    for (const who of [u.marketing, u.admin, u.gk]) await expect(addLine(who)).rejects.toThrow(/row-level security/);
  });

  it("neither reads the board's meetings or scouts players", async () => {
    for (const who of [u.ekonom, u.marketing]) {
      const read = await asUser(db, who, async (q) => ({
        board: (await q<{ ok: boolean }>("select can_read_board($1) as ok", [clubId])).rows[0].ok,
        scout: (await q<{ ok: boolean }>("select can_scout($1) as ok", [clubId])).rows[0].ok,
      }));
      expect(read).toEqual({ board: false, scout: false });
    }
  });

  it("only Medicinskt ansvarig marks availability, not Hjälptränare", async () => {
    const can = (who: string) =>
      asUser(db, who, async (q) => (await q<{ ok: boolean }>("select can_write_availability($1) as ok", [clubId])).rows[0].ok);
    expect(await can(u.medical)).toBe(true);
    expect(await can(u.gk)).toBe(false);
  });
});
