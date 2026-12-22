import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Several teams in one club: an admin reaches every team; other members reach
// every team (all_teams, the default) or only the teams they were given,
// either to work in ('member') or to look at ('viewer').

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
const team = {} as Record<"herr" | "u19" | "u17", string>;
const season = {} as Record<"herr" | "u19" | "u17", string>;
const player = {} as Record<"herr" | "u19" | "u17", string>;
const u = {} as Record<"admin" | "everyAll" | "u19Coach" | "herrCoach" | "newcomer", string>;

const one = async (sql: string, params: unknown[]) => (await db.query<{ id: string }>(sql, params)).rows[0].id;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.everyAll = await createUser(db, "all@example.test");
  u.u19Coach = await createUser(db, "u19@example.test");
  u.herrCoach = await createUser(db, "herr@example.test");
  u.newcomer = await createUser(db, "ny@example.test");
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const [key, name, order] of [
    ["herr", "Herr A", 10],
    ["u19", "U19", 20],
    ["u17", "U17", 30],
  ] as const) {
    team[key] = await one("insert into teams (club_id, name, sort_order) values ($1, $2, $3) returning id", [clubId, name, order]);
    season[key] = await one("insert into seasons (team_id, label) values ($1, '2026') returning id", [team[key]]);
    player[key] = await one("insert into players (team_id, full_name) values ($1, $2) returning id", [team[key], `Spelare ${name}`]);
  }
  for (const id of [u.everyAll, u.u19Coach, u.herrCoach]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = 'head_coach')
     where club_id = $1 and user_id <> $2`,
    [clubId, u.admin],
  );
  // U19's coach works in U19 only. The senior coach works in Herr A and may look at U19.
  await db.query("update club_members set all_teams = false where user_id in ($1, $2)", [u.u19Coach, u.herrCoach]);
  await db.query("insert into team_access (club_id, team_id, user_id, level) values ($1, $2, $3, 'member')", [
    clubId,
    team.u19,
    u.u19Coach,
  ]);
  await db.query("insert into team_access (club_id, team_id, user_id, level) values ($1, $2, $3, 'member')", [
    clubId,
    team.herr,
    u.herrCoach,
  ]);
  await db.query("insert into team_access (club_id, team_id, user_id, level) values ($1, $2, $3, 'viewer')", [
    clubId,
    team.u19,
    u.herrCoach,
  ]);
  // A submitted assessment in each team.
  for (const key of ["herr", "u19", "u17"] as const) {
    await db.query(
      "insert into assessments (season_id, player_id, leader_id, status) values ($1, $2, $3, 'submitted')",
      [season[key], player[key], u.admin],
    );
  }
});

afterAll(async () => {
  await drop?.();
});

const names = (userId: string) =>
  asUser(db, userId, async (q) => (await q<{ name: string }>("select name from teams order by sort_order")).rows.map((r) => r.name));
const count = (userId: string, sql: string) => asUser(db, userId, async (q) => Number((await q(sql)).rows[0].count));

describe("which teams a member reaches", () => {
  it("admins and members with every team see all teams, in the admin's order", async () => {
    expect(await names(u.admin)).toEqual(["Herr A", "U19", "U17"]);
    expect(await names(u.everyAll)).toEqual(["Herr A", "U19", "U17"]);
  });

  it("a member given teams sees only those", async () => {
    expect(await names(u.u19Coach)).toEqual(["U19"]);
    expect(await names(u.herrCoach)).toEqual(["Herr A", "U19"]);
  });

  it("closes players, seasons and assessments of other teams", async () => {
    expect(await count(u.u19Coach, "select count(*) from players")).toBe(1);
    expect(await count(u.u19Coach, "select count(*) from seasons")).toBe(1);
    expect(await count(u.u19Coach, "select count(*) from assessments")).toBe(1);
    expect(await count(u.herrCoach, "select count(*) from players")).toBe(2);
    expect(await count(u.herrCoach, "select count(*) from assessments")).toBe(2);
    expect(await count(u.everyAll, "select count(*) from assessments")).toBe(3);
  });

  it("reports each member's access level", async () => {
    const level = (userId: string, teamId: string) =>
      asUser(db, userId, async (q) => (await q<{ l: string | null }>("select public.team_access_level($1) as l", [teamId])).rows[0].l);
    expect(await level(u.admin, team.u17)).toBe("admin");
    expect(await level(u.everyAll, team.u17)).toBe("member");
    expect(await level(u.herrCoach, team.herr)).toBe("member");
    expect(await level(u.herrCoach, team.u19)).toBe("viewer");
    expect(await level(u.herrCoach, team.u17)).toBeNull();
  });
});

describe("writes", () => {
  const addTactic = (userId: string, teamId: string) =>
    asUser(db, userId, (q) =>
      q("insert into team_tactics (team_id, name, formation_in, formation_out) values ($1, 'T', '4-3-3', '4-4-2')", [teamId]),
    );

  it("a member writes in their own team", async () => {
    await expect(addTactic(u.u19Coach, team.u19)).resolves.toBeTruthy();
    await expect(addTactic(u.herrCoach, team.herr)).resolves.toBeTruthy();
  });

  it("a viewer may look but not change anything", async () => {
    await expect(addTactic(u.herrCoach, team.u19)).rejects.toThrow(/read-only/);
    await expect(
      asUser(db, u.herrCoach, (q) =>
        q("insert into assessments (season_id, player_id, leader_id, status) values ($1, $2, $3, 'draft')", [
          season.u19,
          player.u19,
          u.herrCoach,
        ]),
      ),
    ).rejects.toThrow(/read-only/);
  });

  it("a member without access to a team cannot write there", async () => {
    await expect(addTactic(u.u19Coach, team.herr)).rejects.toThrow(/row-level security/);
  });

  it("only admins set who reaches which team", async () => {
    await expect(
      asUser(db, u.everyAll, (q) =>
        q("insert into team_access (club_id, team_id, user_id) values ($1, $2, $3)", [clubId, team.herr, u.u19Coach]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asUser(db, u.admin, (q) =>
        q("insert into team_access (club_id, team_id, user_id) values ($1, $2, $3)", [clubId, team.herr, u.u19Coach]),
      ),
    ).resolves.toBeTruthy();
  });

  it("members see their own access rows, not others'", async () => {
    expect(await count(u.herrCoach, "select count(*) from team_access")).toBe(2);
    expect(await count(u.admin, "select count(*) from team_access")).toBe(3);
  });
});

describe("create_team", () => {
  const create = (userId: string, copyFrom: string | null) =>
    asUser(db, userId, async (q) =>
      (
        await q<{ id: string }>(
          `select public.create_team($1, 'U16', 11::smallint, true, '2026', '2026-01-01', '2026-12-31',
             array['Försäsong'], '[{"position_code": "MV", "target_count": 1}]'::jsonb,
             '[{"name": "Teknik", "question": "Hur bra?"}]'::jsonb, $2) as id`,
          [clubId, copyFrom],
        )
      ).rows[0].id,
      { commit: true },
    );

  it("lets an admin add a team with its first season, last in the order", async () => {
    const id = await create(u.admin, null);
    const { rows } = await db.query(
      `select t.sort_order, t.has_minors, (select count(*) from seasons s where s.team_id = t.id and s.is_active) as seasons,
              (select count(*) from categories c where c.team_id = t.id) as categories
       from teams t where t.id = $1`,
      [id],
    );
    expect(rows[0]).toMatchObject({ sort_order: 40, has_minors: true, seasons: "1", categories: "1" });
  });

  it("copies the open playing idea, kravprofil and categories, not hidden lines", async () => {
    await db.query(
      "insert into playing_idea_answers (team_id, question_key, part, value, author_id) values ($1, 'game.style', 'game', 'Possession', $2)",
      [team.herr, u.admin],
    );
    await db.query(
      "insert into playing_idea_answers (team_id, question_key, part, value, author_id, max_level) values ($1, 'goals.target', 'goals', 'Topp 3', $2, 1)",
      [team.herr, u.admin],
    );
    await db.query("insert into position_profiles (team_id, position_group, attribute_key, importance) values ($1, 'CB', 'heading', 3)", [
      team.herr,
    ]);
    await db.query("insert into categories (team_id, name, question, sort_order) values ($1, 'Fysik', 'Hur stark?', 1)", [team.herr]);
    const id = await create(u.admin, team.herr);
    const { rows } = await db.query(
      `select (select array_agg(question_key) from playing_idea_answers where team_id = $1) as answers,
              (select count(*) from position_profiles where team_id = $1) as profile,
              (select array_agg(name) from categories where team_id = $1) as categories`,
      [id],
    );
    expect(rows[0]).toEqual({ answers: ["game.style"], profile: "1", categories: ["Fysik"] });
  });

  it("is refused to leaders", async () => {
    await expect(create(u.everyAll, null)).rejects.toThrow(/Not allowed/);
  });
});

describe("invites with teams", () => {
  it("gives a new member only the named teams", async () => {
    const token = (
      await db.query<{ token: string }>(
        "insert into invites (club_id, role, team_ids, created_by) values ($1, 'leader', $2, $3) returning token",
        [clubId, [team.u17], u.admin],
      )
    ).rows[0].token;
    await asUser(db, u.newcomer, (q) => q("select public.accept_invite($1)", [token]), { commit: true });
    expect(await names(u.newcomer)).toEqual(["U17"]);
  });

  it("an invite to every team opens every team for an existing member", async () => {
    const token = (
      await db.query<{ token: string }>("insert into invites (club_id, role, created_by) values ($1, 'leader', $2) returning token", [
        clubId,
        u.admin,
      ])
    ).rows[0].token;
    await asUser(db, u.newcomer, (q) => q("select public.accept_invite($1)", [token]), { commit: true });
    expect((await names(u.newcomer)).length).toBeGreaterThan(1);
  });
});
