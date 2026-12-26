import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Träningsplan: everyone in the club reads the plans; coaches and admins change them.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let otherTeamId: string;

const u = {} as Record<
  "admin" | "coach" | "analyst" | "fitness" | "outsider",
  string
>;

async function setRole(userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubId, userId, key],
  );
}

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.analyst = await createUser(db, "analyst@example.test");
  u.fitness = await createUser(db, "fit@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (
        await q<{ id: string }>(
          "insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id",
          [u.admin],
        )
      ).rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.analyst, u.fitness]) {
    await db.query(
      "insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')",
      [clubId, id],
    );
  }
  await setRole(u.coach, "head_coach");
  await setRole(u.analyst, "recruitment");
  await setRole(u.fitness, "finance");
  teamId = (
    await db.query<{ id: string }>(
      "insert into teams (club_id, name) values ($1, 'Herr') returning id",
      [clubId],
    )
  ).rows[0].id;
  const otherClub = (
    await db.query<{ id: string }>(
      "insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id",
      [u.outsider],
    )
  ).rows[0].id;
  otherTeamId = (
    await db.query<{ id: string }>(
      "insert into teams (club_id, name) values ($1, 'Herr') returning id",
      [otherClub],
    )
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const insert = (userId: string, team: () => string) =>
  asUser(
    db,
    userId,
    async (q) =>
      (
        await q(
          `insert into training_plans (team_id, held_on, title, parts)
         values ($1, '2027-01-12', 'Uppspel', '[{"id": "a", "minutes": 15, "focus": "technique", "exercises": []}]')`,
          [team()],
        )
      ).rowCount,
  );

describe("training_plans", () => {
  it("lets coaches and admins write, not the recruitment team or the Ekonom", async () => {
    expect(await insert(u.coach, () => teamId)).toBe(1);
    expect(await insert(u.admin, () => teamId)).toBe(1);
    await expect(insert(u.analyst, () => teamId)).rejects.toThrow(
      /row-level security/,
    );
    await expect(insert(u.fitness, () => teamId)).rejects.toThrow(
      /row-level security/,
    );
    await expect(insert(u.coach, () => otherTeamId)).rejects.toThrow(
      /row-level security/,
    );
  });

  it("is read by everyone in the club and nobody outside", async () => {
    await db.query(
      "insert into training_plans (team_id, held_on) values ($1, '2027-01-14')",
      [teamId],
    );
    const count = (userId: string) =>
      asUser(db, userId, async (q) =>
        Number(
          (
            await q("select count(*) from training_plans where team_id = $1", [
              teamId,
            ])
          ).rows[0].count,
        ),
      );
    expect(await count(u.fitness)).toBe(1);
    expect(await count(u.outsider)).toBe(0);
  });

  it("can't be changed by the Ekonom or moved to another team, and stamps who changed it", async () => {
    const id = (
      await db.query<{ id: string }>(
        "select id from training_plans where team_id = $1 limit 1",
        [teamId],
      )
    ).rows[0].id;
    expect(
      await asUser(
        db,
        u.fitness,
        async (q) =>
          (await q("update training_plans set title = 'X' where id = $1", [id]))
            .rowCount,
      ),
    ).toBe(0);
    const stamped = await asUser(
      db,
      u.coach,
      async (q) =>
        (
          await q<{ updated_by: string }>(
            "update training_plans set title = 'Ny' where id = $1 returning updated_by",
            [id],
          )
        ).rows,
    );
    expect(stamped).toEqual([{ updated_by: u.coach }]);
    await expect(
      db.query("update training_plans set team_id = $1 where id = $2", [
        otherTeamId,
        id,
      ]),
    ).rejects.toThrow(/another team/);
  });

  it("refuses parts that are not a list, or too many parts", async () => {
    await expect(
      db.query(
        "insert into training_plans (team_id, held_on, parts) values ($1, '2027-01-12', '{}')",
        [teamId],
      ),
    ).rejects.toThrow(/check/);
    await expect(
      db.query(
        "insert into training_plans (team_id, held_on, parts) values ($1, '2027-01-12', $2)",
        [
          teamId,
          JSON.stringify(
            Array.from({ length: 21 }, (_, i) => ({ id: String(i) })),
          ),
        ],
      ),
    ).rejects.toThrow(/check/);
  });
});
