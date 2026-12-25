import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Scouting assignments: the sporting director sends them, the head scout (the
// leader of the recruitment group in the org chart) passes them on, scouts
// take them and mark them done. Who may do what, and who may read them.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let otherClubTeamId: string;
let scoutedId: string;

const u = {} as Record<"admin" | "sporting" | "board" | "head" | "scout" | "scout2" | "coach" | "medical" | "outsider", string>;

async function setRole(userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubId, userId, key],
  );
}

const CREATE = `select create_scout_assignment(
  p_team_id => $1, p_kind => $2, p_title => $3, p_receiver => $4, p_scout_id => $5,
  p_scouted_player_id => $6, p_priorities => $7::jsonb, p_attributes => $8::text[]) as id`;

async function create(
  userId: string,
  kind: string,
  receiver: string,
  { scout = null, player = null, priorities = "[]", attributes = "{}", team = teamId }: { scout?: string | null; player?: string | null; priorities?: string; attributes?: string; team?: string } = {},
) {
  return asUser(db, userId, async (q) => (await q<{ id: string }>(CREATE, [team, kind, "Uppdrag", receiver, scout, player, priorities, attributes])).rows[0].id, {
    commit: true,
  });
}

const call = (userId: string, sql: string, params: unknown[]) => asUser(db, userId, (q) => q(sql, params), { commit: true });

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  for (const key of ["admin", "sporting", "board", "head", "scout", "scout2", "coach", "medical", "outsider"]) {
    u[key as keyof typeof u] = await createUser(db, `${key}@example.test`);
  }
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin])).rows[0].id,
    { commit: true },
  );
  for (const id of [u.sporting, u.board, u.head, u.scout, u.scout2, u.coach, u.medical]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.sporting, "sporting_director");
  await setRole(u.board, "board");
  await setRole(u.head, "recruitment");
  await setRole(u.scout, "recruitment");
  await setRole(u.scout2, "recruitment");
  await setRole(u.coach, "head_coach");
  await setRole(u.medical, "medical");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  scoutedId = (
    await db.query<{ id: string }>(
      "insert into scouted_players (team_id, full_name, position_group) values ($1, 'Påhittad Spelare', 'FB') returning id",
      [teamId],
    )
  ).rows[0].id;

  const otherClub = await asUser(
    db,
    u.outsider,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id", [u.outsider])).rows[0].id,
    { commit: true },
  );
  otherClubTeamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [otherClub])).rows[0]
    .id;
});

afterAll(async () => {
  await drop?.();
});

describe("head scout", () => {
  it("is nobody until the recruitment group in the org chart has a leader", async () => {
    const before = await asUser(db, u.sporting, async (q) => (await q<{ id: string | null }>("select head_scout_id($1) as id", [clubId])).rows[0].id);
    expect(before).toBeNull();
    await expect(create(u.sporting, "profile", "head_scout")).rejects.toThrow(/no head scout/);

    const unit = (await db.query<{ id: string }>("insert into club_org_units (club_id, name) values ($1, 'Rekrytering') returning id", [clubId]))
      .rows[0].id;
    await db.query("insert into club_org_members (club_id, unit_id, user_id, is_lead) values ($1, $2, $3, true)", [clubId, unit, u.head]);
    const after = await asUser(db, u.scout, async (q) => (await q<{ id: string }>("select head_scout_id($1) as id", [clubId])).rows[0].id);
    expect(after).toBe(u.head);
  });
});

describe("sending assignments", () => {
  it("the sporting director, the board and admins may send; scouts, coaches and others may not", async () => {
    for (const id of [u.sporting, u.board, u.admin]) {
      expect(await create(id, "profile", "team")).toBeTruthy();
    }
    for (const id of [u.scout, u.head, u.coach, u.medical, u.outsider]) {
      await expect(create(id, "profile", "team")).rejects.toThrow();
    }
  });

  it("goes to the head scout as new, to one scout as active with that scout", async () => {
    const toHead = await create(u.sporting, "profile", "head_scout");
    const toScout = await create(u.sporting, "player", "scout", { scout: u.scout, player: scoutedId });
    const { rows } = await db.query("select id, status from scout_assignments where id = any($1)", [[toHead, toScout]]);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.status]))).toEqual({ [toHead]: "new", [toScout]: "active" });
    const people = await db.query("select user_id from scout_assignment_people where assignment_id = $1", [toScout]);
    expect(people.rows.map((r) => r.user_id)).toEqual([u.scout]);
  });

  it("only a recruitment member can be the receiving scout", async () => {
    await expect(create(u.sporting, "profile", "scout", { scout: u.coach })).rejects.toThrow(/Not a scout/);
  });

  it("a player assignment needs a player of the same team; other teams are refused", async () => {
    await expect(create(u.sporting, "player", "team")).rejects.toThrow();
    await expect(create(u.outsider, "profile", "team", { team: teamId })).rejects.toThrow();
    await expect(create(u.sporting, "profile", "team", { team: otherClubTeamId })).rejects.toThrow();
  });

  it("a new priority list replaces the old one", async () => {
    const first = await create(u.sporting, "priority", "head_scout", { priorities: '[{"group":"FB","level":"urgent"}]' });
    const second = await create(u.sporting, "priority", "team", { priorities: '[{"group":"ST","level":"high"},{"group":"GK","level":"normal"}]' });
    const { rows } = await db.query("select id, status, receiver from scout_assignments where id = any($1)", [[first, second]]);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId[first].status).toBe("cancelled");
    expect(byId[second]).toMatchObject({ status: "active", receiver: "team" });
    await expect(create(u.sporting, "priority", "team", { priorities: '[{"group":"XX","level":"high"}]' })).rejects.toThrow();
    await expect(create(u.sporting, "priority", "team")).rejects.toThrow();
  });
});

describe("distributing and working", () => {
  it("the head scout distributes to scouts; a scout cannot", async () => {
    const id = await create(u.sporting, "profile", "head_scout");
    await expect(call(u.scout, "select distribute_scout_assignment($1, $2, 'x')", [id, [u.scout2]])).rejects.toThrow();
    await expect(call(u.head, "select distribute_scout_assignment($1, $2, 'x')", [id, [u.coach]])).rejects.toThrow(/Not a scout/);
    await call(u.head, "select distribute_scout_assignment($1, $2, 'Sara tar seniorlagen')", [id, [u.scout, u.scout2]]);
    const { rows } = await db.query("select status, delegate_note from scout_assignments where id = $1", [id]);
    expect(rows[0]).toEqual({ status: "active", delegate_note: "Sara tar seniorlagen" });

    // Each scout marks their part; the assignment is done when both have.
    await expect(call(u.coach, "select set_scout_assignment_part_done($1, true)", [id])).rejects.toThrow();
    await call(u.scout, "select set_scout_assignment_part_done($1, true)", [id]);
    expect((await db.query("select status from scout_assignments where id = $1", [id])).rows[0].status).toBe("active");
    await call(u.scout2, "select set_scout_assignment_part_done($1, true)", [id]);
    expect((await db.query("select status from scout_assignments where id = $1", [id])).rows[0].status).toBe("done");
    await call(u.scout2, "select set_scout_assignment_part_done($1, false)", [id]);
    expect((await db.query("select status from scout_assignments where id = $1", [id])).rows[0].status).toBe("active");
  });

  it("a scout takes an assignment sent to the whole team, not one sent to the head scout", async () => {
    const forTeam = await create(u.sporting, "profile", "team");
    const forHead = await create(u.sporting, "profile", "head_scout");
    await call(u.scout2, "select take_scout_assignment($1)", [forTeam]);
    await expect(call(u.scout2, "select take_scout_assignment($1)", [forHead])).rejects.toThrow();
    await expect(call(u.coach, "select take_scout_assignment($1)", [forTeam])).rejects.toThrow();
  });

  it("only the senders close or cancel", async () => {
    const id = await create(u.sporting, "profile", "head_scout");
    await expect(call(u.scout, "select set_scout_assignment_status($1, 'cancelled')", [id])).rejects.toThrow();
    await call(u.board, "select set_scout_assignment_status($1, 'done')", [id]);
    expect((await db.query("select status from scout_assignments where id = $1", [id])).rows[0].status).toBe("done");
    await call(u.sporting, "select set_scout_assignment_status($1, 'active')", [id]);
    // Nobody has it yet, so it goes back to the head scout.
    expect((await db.query("select status from scout_assignments where id = $1", [id])).rows[0].status).toBe("new");
  });

  it("the head scout sets scouts' areas; scouts cannot", async () => {
    await call(u.head, "select set_scout_area($1, $2, 'Uppland, U19-serier')", [clubId, u.scout]);
    await expect(call(u.scout, "select set_scout_area($1, $2, 'Allt')", [clubId, u.scout2])).rejects.toThrow();
    await expect(call(u.head, "select set_scout_area($1, $2, 'X')", [clubId, u.coach])).rejects.toThrow();
    const scouts = await asUser(db, u.sporting, async (q) => (await q("select * from club_scouts($1)", [clubId])).rows);
    expect(scouts[0]).toMatchObject({ user_id: u.head, is_head: true });
    expect(scouts.find((s) => s.user_id === u.scout)?.area).toBe("Uppland, U19-serier");
    expect(scouts.map((s) => s.user_id)).not.toContain(u.coach);
  });

  it("reports and proposed players point to an assignment of the same team only", async () => {
    const id = await create(u.sporting, "player", "scout", { scout: u.scout, player: scoutedId });
    await asUser(
      db,
      u.scout,
      (q) => q("insert into scout_reports (scouted_player_id, summary, assignment_id) values ($1, 'Bra', $2)", [scoutedId, id]),
      { commit: true },
    );
    const otherTeam = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Dam') returning id", [clubId])).rows[0].id;
    await expect(
      db.query("insert into scouted_players (team_id, full_name, position_group, assignment_id) values ($1, 'X', 'GK', $2)", [otherTeam, id]),
    ).rejects.toThrow(/another team/);
  });
});

describe("reading", () => {
  it("those who read Scouting read assignments; medical staff and other clubs don't", async () => {
    const read = (id: string) => asUser(db, id, async (q) => (await q("select id from scout_assignments")).rows.length);
    expect(await read(u.scout)).toBeGreaterThan(0);
    expect(await read(u.coach)).toBeGreaterThan(0);
    expect(await read(u.medical)).toBe(0);
    expect(await read(u.outsider)).toBe(0);
    const people = await asUser(db, u.outsider, async (q) => (await q("select * from scout_assignment_people")).rows.length);
    expect(people).toBe(0);
    // Nobody writes the tables directly.
    await expect(asUser(db, u.sporting, (q) => q("update scout_assignments set title = 'x'"), { commit: true })).rejects.toThrow();
  });
});
