import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Staff roles, the who-sees-what matrix and hidden answers in the playing idea.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;

const u = {} as Record<"admin" | "board" | "sportingDirector" | "coach" | "gkCoach" | "medical" | "outsider", string>;

async function setRole(userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubId, userId, key],
  );
}

const count = (rows: unknown[]) => rows.length;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test");
  u.board = await createUser(db, "board@example.test");
  u.sportingDirector = await createUser(db, "sd@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.gkCoach = await createUser(db, "gk@example.test");
  u.medical = await createUser(db, "med@example.test");
  u.outsider = await createUser(db, "out@example.test");

  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const id of [u.board, u.sportingDirector, u.coach, u.gkCoach, u.medical]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.board, "board");
  await setRole(u.sportingDirector, "sporting_director");
  await setRole(u.gkCoach, "assistant_coach");
  await setRole(u.medical, "medical");
  teamId = (
    await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

describe("staff roles", () => {
  it("can't be reset to the built-in roles by calling the setup function", async () => {
    await expect(asUser(db, u.coach, (q) => q("select seed_staff_roles($1)", [clubId]))).rejects.toThrow(
      /permission denied/,
    );
  });

  it("a new club gets the built-in roles and its creator starts as head coach", async () => {
    const { rows } = await db.query("select key from staff_roles where club_id = $1 order by sort_order", [clubId]);
    expect(rows.map((r) => r.key)).toEqual([
      "board",
      "sporting_director",
      "recruitment",
      "head_coach",
      "assistant_coach",
      "medical",
      "finance",
      "marketing",
    ]);
    const creator = await db.query(
      "select r.key from club_members m join staff_roles r on r.id = m.staff_role_id where m.user_id = $1",
      [u.admin],
    );
    expect(creator.rows[0].key).toBe("head_coach");
  });

  it("members added without a role start as head coach", async () => {
    const { rows } = await db.query(
      "select r.key from club_members m join staff_roles r on r.id = m.staff_role_id where m.user_id = $1",
      [u.coach],
    );
    expect(rows[0].key).toBe("head_coach");
  });

  it("admins add and remove their own roles but cannot remove built-in ones", async () => {
    await asUser(db, u.admin, async (q) => {
      const { rows } = await q<{ id: string }>(
        "insert into staff_roles (club_id, name, level, area) values ($1, 'Videoanalytiker', 3, 'scouting') returning id",
        [clubId],
      );
      expect((await q("delete from staff_roles where id = $1", [rows[0].id])).rowCount).toBe(1);
      expect((await q("delete from staff_roles where club_id = $1 and key = 'recruitment'", [clubId])).rowCount).toBe(0);
    });
  });

  it("leaders cannot add roles or change their own role", async () => {
    await expect(
      asUser(db, u.coach, (q) =>
        q("insert into staff_roles (club_id, name, level, area) values ($1, 'Kung', 1, 'board')", [clubId]),
      ),
    ).rejects.toThrow(/row-level security/);
    const changed = await asUser(db, u.coach, (q) =>
      q(
        "update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = 'board') where user_id = $2",
        [clubId, u.coach],
      ),
    );
    expect(changed.rowCount).toBe(0);
  });

  it("an invite carries its staff role to the new member", async () => {
    const newcomer = await createUser(db, "new@example.test");
    const token = (
      await db.query<{ token: string }>(
        `insert into invites (club_id, email, role, staff_role_id, created_by)
         values ($1, 'new@example.test', 'leader', (select id from staff_roles where club_id = $1 and key = 'recruitment'), $2)
         returning token`,
        [clubId, u.admin],
      )
    ).rows[0].token;
    await asUser(db, newcomer, (q) => q("select accept_invite($1)", [token]), { commit: true });
    const { rows } = await db.query(
      "select r.key from club_members m join staff_roles r on r.id = m.staff_role_id where m.user_id = $1",
      [newcomer],
    );
    expect(rows[0].key).toBe("recruitment");
  });

  it("a role from another club cannot be given to a member", async () => {
    const other = await asUser(
      db,
      u.outsider,
      async (q) =>
        (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id", [u.outsider]))
          .rows[0].id,
      { commit: true },
    );
    await expect(
      db.query(
        "update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = 'board') where club_id = $2 and user_id = $3",
        [other, clubId, u.coach],
      ),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("writing the playing idea", () => {
  it("each area writes only its own part", async () => {
    await asUser(db, u.coach, (q) =>
      q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'game.build_up', 'game', 'direct')", [
        teamId,
      ]),
    );
    await expect(
      asUser(db, u.coach, (q) =>
        q("insert into playing_idea_notes (team_id, part, body) values ($1, 'club_line', 'Ungt lag')", [teamId]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asUser(db, u.board, (q) =>
        q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'game.tempo', 'game', 'high')", [
          teamId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asUser(db, u.medical, (q) =>
        q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'physical.speed', 'physical', 'high')", [
          teamId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("the sporting director and the coaches share the squad, the game and the physical profile", async () => {
    await asUser(db, u.sportingDirector, async (q) => {
      await q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'game.block', 'game', 'high')", [teamId]);
      await q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'physical.speed', 'physical', 'high')", [teamId]);
    });
    await asUser(db, u.coach, (q) =>
      q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'squad.age_profile', 'squad', 'young')", [teamId]),
    );
    // Club line, goals and finance stay the board's alone.
    for (const part of ["club_line", "goals", "finance"]) {
      await expect(
        asUser(db, u.sportingDirector, (q) => q("insert into playing_idea_notes (team_id, part, body) values ($1, $2, 'x')", [teamId, part])),
      ).rejects.toThrow(/row-level security/);
    }
  });

  it("of the coaches only the head coach fills in the squad; a Hjälptränare reads it", async () => {
    await expect(
      asUser(db, u.gkCoach, (q) =>
        q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'squad.size', 'squad', 'large')", [teamId]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asUser(db, u.gkCoach, (q) => q("insert into playing_idea_notes (team_id, part, body) values ($1, 'squad', 'x')", [teamId])),
    ).rejects.toThrow(/row-level security/);
    await asUser(
      db,
      u.coach,
      (q) => q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'squad.depth', 'squad', 'two')", [teamId]),
      { commit: true },
    );
    const seen = await asUser(db, u.gkCoach, async (q) => {
      const { rows } = await q("select value from playing_idea_answers where team_id = $1 and question_key = 'squad.depth'", [teamId]);
      return rows.length;
    });
    expect(seen).toBe(1);
    await asUser(db, u.coach, (q) => q("delete from playing_idea_answers where team_id = $1 and question_key = 'squad.depth'", [teamId]), { commit: true });
  });

  it("a Hjälptränare answers the game's questions, the goalkeeper's too", async () => {
    await asUser(db, u.gkCoach, async (q) => {
      await q(
        "insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'game.gk_distribution', 'game', 'long')",
        [teamId],
      );
      await q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'game.tempo', 'game', 'high')", [teamId]);
    });
  });

  it("the author is always the one saving", async () => {
    const author = await asUser(db, u.coach, async (q) => {
      const { rows } = await q<{ author_id: string }>(
        "insert into playing_idea_answers (team_id, question_key, part, value, author_id) values ($1, 'game.width', 'game', 'wide', $2) returning author_id",
        [teamId, u.board],
      );
      return rows[0].author_id;
    });
    expect(author).toBe(u.coach);
  });

  it("a coach cannot hide an answer, and nobody can hide one from themselves", async () => {
    await expect(
      asUser(db, u.coach, (q) =>
        q(
          "insert into playing_idea_answers (team_id, question_key, part, value, max_level) values ($1, 'game.press', 'game', 'high', 2)",
          [teamId],
        ),
      ),
    ).rejects.toThrow(/cannot be hidden/);
    await expect(
      asUser(db, u.sportingDirector, (q) =>
        q("insert into playing_idea_notes (team_id, part, body, max_level) values ($1, 'squad', 'Hemligt', 1)", [teamId]),
      ),
    ).rejects.toThrow(/hidden from its own author/);
  });

  it("only the head coach, the sporting director and admins write the requirement profile", async () => {
    await asUser(db, u.coach, (q) =>
      q("insert into position_profiles (team_id, position_group, attribute_key, importance) values ($1, 'CB', 'heading', 3)", [
        teamId,
      ]),
    );
    await expect(
      asUser(db, u.medical, (q) =>
        q("insert into position_profiles (team_id, position_group, attribute_key, importance) values ($1, 'ST', 'finishing', 3)", [
          teamId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
    const read = await asUser(db, u.medical, async (q) =>
      count((await q("select 1 from position_profiles where team_id = $1", [teamId])).rows),
    );
    expect(read).toBe(0); // nothing committed above; reading is allowed, the table is empty
  });
});

describe("who sees what", () => {
  beforeAll(async () => {
    // Committed as the board: one open line, one kept to the board.
    await asUser(
      db,
      u.board,
      async (q) => {
        await q("insert into playing_idea_notes (team_id, part, body) values ($1, 'club_line', 'Ungt lag')", [teamId]);
        await q("insert into playing_idea_notes (team_id, part, body, max_level) values ($1, 'club_line', 'Byta tränare i juli', 1)", [
          teamId,
        ]);
        await q("insert into playing_idea_notes (team_id, part, body) values ($1, 'goals', 'Topp 3')", [teamId]);
        await q("insert into playing_idea_notes (team_id, part, body) values ($1, 'finance', 'Budget')", [teamId]);
      },
      { commit: true },
    );
  });

  const bodies = (userId: string) =>
    asUser(db, userId, async (q) =>
      (await q<{ body: string }>("select body from playing_idea_notes where team_id = $1 order by body", [teamId])).rows.map(
        (r) => r.body,
      ),
    );

  it("the board reads everything it wrote", async () => {
    expect(await bodies(u.board)).toEqual(["Budget", "Byta tränare i juli", "Topp 3", "Ungt lag"]);
  });

  it("the sporting director reads goals but not the finance or the board-only line", async () => {
    expect(await bodies(u.sportingDirector)).toEqual(["Topp 3", "Ungt lag"]);
  });

  it("the head coach, who is also admin, sees only the open club line", async () => {
    expect(await bodies(u.admin)).toEqual(["Ungt lag"]);
    expect(await bodies(u.coach)).toEqual(["Ungt lag"]);
  });

  it("medical staff see none of it by default", async () => {
    expect(await bodies(u.medical)).toEqual([]);
  });

  it("a hidden line cannot be found by updating or deleting it", async () => {
    const result = await asUser(db, u.admin, async (q) => ({
      updated: (await q("update playing_idea_notes set body = 'x' where team_id = $1", [teamId])).rowCount,
      deleted: (await q("delete from playing_idea_notes where team_id = $1", [teamId])).rowCount,
    }));
    expect(result).toEqual({ updated: 0, deleted: 0 });
  });

  it("an admin opening goals to coaches shows them, but never the board-only line", async () => {
    await asUser(db, u.admin, async (q) => {
      await q(
        "insert into visibility_rules (club_id, part, staff_role_id) select $1, 'goals', id from staff_roles where club_id = $1 and key = 'head_coach'",
        [clubId],
      );
      const { rows } = await q<{ body: string }>("select body from playing_idea_notes where team_id = $1 order by body", [
        teamId,
      ]);
      expect(rows.map((r) => r.body)).toEqual(["Topp 3", "Ungt lag"]);
    });
  });

  it("leaders cannot change the matrix", async () => {
    await expect(
      asUser(db, u.coach, (q) =>
        q(
          "insert into visibility_rules (club_id, part, staff_role_id) select $1, 'finance', id from staff_roles where club_id = $1 and key = 'head_coach'",
          [clubId],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("the board cannot hide a part the admin has locked", async () => {
    await expect(
      asUser(db, u.board, (q) =>
        q("insert into playing_idea_notes (team_id, part, body, max_level) values ($1, 'finance', 'x', 1)", [teamId]),
      ),
    ).rejects.toThrow(/cannot be hidden further/);
  });

  it("outsiders see nothing", async () => {
    expect(await bodies(u.outsider)).toEqual([]);
  });
});

describe("save_position_profile", () => {
  const rows = JSON.stringify([
    { position_group: "CB", attribute_key: "heading", importance: 3 },
    { position_group: "ST", attribute_key: "finishing", importance: 2 },
  ]);

  it("replaces the profile for coaches", async () => {
    const n = await asUser(db, u.coach, async (q) => {
      await q("select save_position_profile($1, $2::jsonb)", [teamId, rows]);
      await q("select save_position_profile($1, $2::jsonb)", [teamId, rows]);
      return (await q("select count(*)::int as n from position_profiles where team_id = $1", [teamId])).rows[0].n;
    });
    expect(n).toBe(2);
  });

  it("refuses others", async () => {
    await expect(asUser(db, u.board, (q) => q("select save_position_profile($1, $2::jsonb)", [teamId, rows]))).rejects.toThrow(
      /Only the head coach and the sporting director/,
    );
  });
});

describe("an admin stands in for a part nobody holds", () => {
  let smallClub: string;
  let smallTeam: string;
  let owner: string;
  let director: string;
  let formerBoard: string;

  beforeAll(async () => {
    owner = await createUser(db, "small-admin@example.test");
    director = await createUser(db, "small-sd@example.test");
    formerBoard = await createUser(db, "small-board@example.test");
    smallClub = await asUser(
      db,
      owner,
      async (q) =>
        (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Liten klubb', 'liten-klubb', $1) returning id", [owner]))
          .rows[0].id,
      { commit: true },
    );
    smallTeam = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [smallClub]))
      .rows[0].id;
    // A board member wrote an open line and a board-only line, then left the club.
    await db.query(
      `insert into club_members (club_id, user_id, role, staff_role_id)
       values ($1, $2, 'leader', (select id from staff_roles where club_id = $1 and key = 'board'))`,
      [smallClub, formerBoard],
    );
    await asUser(
      db,
      formerBoard,
      async (q) => {
        await q("insert into playing_idea_notes (team_id, part, body) values ($1, 'club_line', 'Öppen rad')", [smallTeam]);
        await q("insert into playing_idea_notes (team_id, part, body, max_level) values ($1, 'club_line', 'Dold rad', 1)", [smallTeam]);
      },
      { commit: true },
    );
    await db.query("delete from club_members where club_id = $1 and user_id = $2", [smallClub, formerBoard]);
  });

  it("the admin, a head coach, writes the board's part and the squad", async () => {
    await asUser(db, owner, async (q) => {
      await q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'squad.age_profile', 'squad', 'young')", [
        smallTeam,
      ]);
      await q("insert into playing_idea_notes (team_id, part, body) values ($1, 'goals', 'Topp 3')", [smallTeam]);
    });
  });

  it("but reads only the open lines a former board member left", async () => {
    const bodies = await asUser(db, owner, async (q) =>
      (await q<{ body: string }>("select body from playing_idea_notes where team_id = $1 order by body", [smallTeam])).rows.map((r) => r.body),
    );
    expect(bodies).toEqual(["Öppen rad"]);
  });

  it("a leader who is not admin does not stand in", async () => {
    const leader = await createUser(db, "small-leader@example.test");
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [smallClub, leader]);
    await expect(
      asUser(db, leader, (q) => q("insert into playing_idea_notes (team_id, part, body) values ($1, 'goals', 'Topp 3')", [smallTeam])),
    ).rejects.toThrow(/row-level security/);
  });

  it("stops standing in once someone holds the role", async () => {
    await db.query(
      `insert into club_members (club_id, user_id, role, staff_role_id)
       values ($1, $2, 'leader', (select id from staff_roles where club_id = $1 and key = 'board'))`,
      [smallClub, director],
    );
    await expect(
      asUser(db, owner, (q) => q("insert into playing_idea_notes (team_id, part, body) values ($1, 'goals', 'Topp 3')", [smallTeam])),
    ).rejects.toThrow(/row-level security/);
    // The squad is the head coach's own part now, so the admin keeps writing it.
    await asUser(db, owner, (q) =>
      q("insert into playing_idea_answers (team_id, question_key, part, value) values ($1, 'squad.age_profile', 'squad', 'young')", [smallTeam]),
    );
  });
});
