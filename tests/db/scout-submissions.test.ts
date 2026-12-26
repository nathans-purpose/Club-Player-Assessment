import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Reports to the sporting director: the recruitment team sends scout reports
// and analyses, the sporting director reads them and marks them read.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let otherTeamId: string;
let scoutedId: string;
let reportId: string;
let opponentId: string;

const u = {} as Record<"admin" | "sporting" | "scout" | "scout2" | "coach" | "medical" | "outsider", string>;

async function setRole(userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubId, userId, key],
  );
}

const SEND = `select send_scout_submission(p_team_id => $1, p_kind => $2, p_title => $3, p_message => $4,
  p_scouted_player_id => $5, p_scout_report_id => $6, p_opponent_report_id => $7) as id`;

function send(
  userId: string,
  kind: string,
  { team = teamId, message = null, player = null, report = null, opponent = null }: { team?: string; message?: string | null; player?: string | null; report?: string | null; opponent?: string | null } = {},
) {
  return asUser(db, userId, async (q) => (await q<{ id: string }>(SEND, [team, kind, "Rapport", message, player, report, opponent])).rows[0].id, {
    commit: true,
  });
}

const visible = (userId: string) =>
  asUser(db, userId, async (q) => (await q<{ id: string; read_at: string | null }>("select id, read_at from scout_submissions order by created_at")).rows);

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  for (const key of ["admin", "sporting", "scout", "scout2", "coach", "medical", "outsider"]) {
    u[key as keyof typeof u] = await createUser(db, `${key}@example.test`);
  }
  clubId = await asUser(
    db,
    u.admin,
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin])).rows[0].id,
    { commit: true },
  );
  for (const id of [u.sporting, u.scout, u.scout2, u.coach, u.medical]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.sporting, "sporting_director");
  await setRole(u.scout, "recruitment");
  await setRole(u.scout2, "recruitment");
  await setRole(u.coach, "head_coach");
  await setRole(u.medical, "medical");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  scoutedId = (
    await db.query<{ id: string }>("insert into scouted_players (team_id, full_name, position_group) values ($1, 'Påhittad Spelare', 'FB') returning id", [teamId])
  ).rows[0].id;
  reportId = (
    await db.query<{ id: string }>("insert into scout_reports (scouted_player_id, summary, author_id) values ($1, 'Bra', $2) returning id", [scoutedId, u.scout])
  ).rows[0].id;
  opponentId = (
    await db.query<{ id: string }>("insert into opponent_reports (id, team_id, opponent, author_id) values (gen_random_uuid(), $1, 'Motståndarlaget', $2) returning id", [
      teamId,
      u.scout,
    ])
  ).rows[0].id;
  const other = await asUser(
    db,
    u.outsider,
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Annan', 'annan', $1) returning id", [u.outsider])).rows[0].id,
    { commit: true },
  );
  otherTeamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [other])).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

describe("sending", () => {
  it("the recruitment team sends player reports, opponent analyses and own analyses", async () => {
    expect(await send(u.scout, "player", { player: scoutedId, report: reportId, message: "Titta på honom" })).toBeTruthy();
    expect(await send(u.scout, "opponent", { opponent: opponentId })).toBeTruthy();
    expect(await send(u.scout2, "analysis", { message: "Vi tappar bollen på kanterna." })).toBeTruthy();
  });

  it("refuses those outside Scouting, other teams and broken links", async () => {
    await expect(send(u.medical, "analysis", { message: "x" })).rejects.toThrow(/Not allowed/);
    await expect(send(u.outsider, "analysis", { message: "x" })).rejects.toThrow(/Not allowed/);
    await expect(send(u.scout, "analysis", { team: otherTeamId, message: "x" })).rejects.toThrow(/Not allowed/);
    await expect(send(u.scout, "player")).rejects.toThrow();
    await expect(send(u.scout, "analysis")).rejects.toThrow();
    await expect(send(u.scout, "opponent")).rejects.toThrow(/Pick a report/);
    const otherPlayer = (
      await db.query<{ id: string }>("insert into scouted_players (team_id, full_name, position_group) values ($1, 'Annan', 'CB') returning id", [teamId])
    ).rows[0].id;
    await expect(send(u.scout, "player", { player: otherPlayer, report: reportId })).rejects.toThrow(/another player/);
  });

  it("cannot be written directly", async () => {
    await expect(
      asUser(db, u.scout, (q) => q("insert into scout_submissions (team_id, kind, title, message) values ($1, 'analysis', 'x', 'y')", [teamId])),
    ).rejects.toThrow();
  });
});

describe("reading", () => {
  it("the sporting director and admin read all; a scout only their own; others nothing", async () => {
    expect(await visible(u.sporting)).toHaveLength(3);
    expect(await visible(u.admin)).toHaveLength(3);
    expect(await visible(u.scout)).toHaveLength(2);
    expect(await visible(u.scout2)).toHaveLength(1);
    expect(await visible(u.coach)).toHaveLength(0);
    expect(await visible(u.outsider)).toHaveLength(0);
  });

  it("the sporting director marks one or all read, and unread again; scouts cannot", async () => {
    const [first] = await visible(u.sporting);
    await asUser(db, u.sporting, (q) => q("select set_scout_submission_read($1, $2, true)", [teamId, first.id]), { commit: true });
    expect((await visible(u.scout)).find((r) => r.id === first.id)?.read_at).toBeTruthy();
    await asUser(db, u.sporting, (q) => q("select set_scout_submission_read($1, null, true)", [teamId]), { commit: true });
    expect((await visible(u.sporting)).every((r) => r.read_at)).toBe(true);
    await asUser(db, u.sporting, (q) => q("select set_scout_submission_read($1, $2, false)", [teamId, first.id]), { commit: true });
    expect((await visible(u.sporting)).find((r) => r.id === first.id)?.read_at).toBeNull();
    await expect(asUser(db, u.scout, (q) => q("select set_scout_submission_read($1, null, true)", [teamId]), { commit: true })).rejects.toThrow(/Not allowed/);
  });
});
