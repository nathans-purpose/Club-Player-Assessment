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

  it("the sporting director marks one or all read, and unread again, for themselves; scouts cannot", async () => {
    const inbox = (userId: string) =>
      asUser(db, userId, async (q) => (await q<{ submission_id: string; read: boolean }>("select * from my_scout_inbox($1)", [teamId])).rows);
    const [first] = await inbox(u.sporting);
    await asUser(db, u.sporting, (q) => q("select set_scout_submission_read($1, $2, true)", [teamId, first.submission_id]), { commit: true });
    // The sender sees that it has been read.
    expect((await visible(u.scout)).find((r) => r.id === first.submission_id)?.read_at).toBeTruthy();
    await asUser(db, u.sporting, (q) => q("select set_scout_submission_read($1, null, true)", [teamId]), { commit: true });
    expect((await inbox(u.sporting)).every((r) => r.read)).toBe(true);
    await asUser(db, u.sporting, (q) => q("select set_scout_submission_read($1, $2, false)", [teamId, first.submission_id]), { commit: true });
    expect((await inbox(u.sporting)).find((r) => r.submission_id === first.submission_id)?.read).toBe(false);
    expect(await inbox(u.scout)).toEqual([]);
    await expect(
      asUser(db, u.scout, (q) => q("select set_scout_submission_read($1, $2, true)", [teamId, first.submission_id]), { commit: true }),
    ).rejects.toThrow(/Not allowed/);
  });
});

describe("replies", () => {
  const REPLY = "select reply_scout_submission($1, $2, $3, $4) as id";
  const reply = (userId: string, submissionId: string, audience: string, message = "Tack, bra jobbat") =>
    asUser(db, userId, async (q) => (await q<{ id: string }>(REPLY, [teamId, submissionId, audience, message])).rows[0].id, { commit: true });
  // Replies a person sees, with whether that person has read them.
  const inbox = (userId: string) =>
    asUser(
      db,
      userId,
      async (q) =>
        (
          await q<{ id: string; audience: string; read: boolean }>(
            `select r.id, r.audience, exists (select 1 from scout_submission_reply_reads x where x.reply_id = r.id and x.user_id = auth.uid()) as read
             from scout_submission_replies r order by r.created_at`,
          )
        ).rows,
    );
  let fromScout: string;
  let fromScout2: string;

  beforeAll(async () => {
    const rows = await asUser(db, u.sporting, async (q) => (await q<{ id: string; sent_by: string }>("select id, sent_by from scout_submissions order by created_at")).rows);
    fromScout = rows.find((r) => r.sent_by === u.scout)!.id;
    fromScout2 = rows.find((r) => r.sent_by === u.scout2)!.id;
  });

  it("a reply to the sender reaches only the sender; one to the team reaches the whole recruitment team", async () => {
    const toSender = await reply(u.sporting, fromScout, "sender");
    const toTeam = await reply(u.sporting, fromScout2, "team", "Alla: titta på kanterna");
    expect((await inbox(u.scout)).map((r) => r.id)).toEqual([toSender, toTeam]);
    expect((await inbox(u.scout2)).map((r) => r.id)).toEqual([toTeam]);
    expect(await inbox(u.coach)).toHaveLength(0);
    expect(await inbox(u.outsider)).toHaveLength(0);
    // The team now sees the report the team reply is about, not the others.
    expect((await visible(u.scout)).map((r) => r.id)).toContain(fromScout2);
    expect((await visible(u.scout2)).map((r) => r.id)).not.toContain(fromScout);
    expect(await visible(u.coach)).toHaveLength(0);
    // The sporting director sees every reply, and has read their own.
    expect((await inbox(u.sporting)).every((r) => r.read)).toBe(true);
    // Answering marks the report read.
    expect((await visible(u.scout)).find((r) => r.id === fromScout)?.read_at).toBeTruthy();
  });

  it("every receiver has a read mark of their own", async () => {
    const team = (await inbox(u.scout2))[0];
    expect(team.read).toBe(false);
    await asUser(db, u.scout2, (q) => q("select set_scout_reply_read($1, $2, true)", [teamId, team.id]), { commit: true });
    expect((await inbox(u.scout2))[0].read).toBe(true);
    expect((await inbox(u.scout)).find((r) => r.id === team.id)?.read).toBe(false);
    await asUser(db, u.scout, (q) => q("select set_scout_reply_read($1, null, true)", [teamId]), { commit: true });
    expect((await inbox(u.scout)).every((r) => r.read)).toBe(true);
    await asUser(db, u.scout, (q) => q("select set_scout_reply_read($1, $2, false)", [teamId, team.id]), { commit: true });
    expect((await inbox(u.scout)).find((r) => r.id === team.id)?.read).toBe(false);
    expect((await inbox(u.scout2))[0].read).toBe(true);
  });

  it("only those who direct scouting reply, and only those who receive mark read", async () => {
    await expect(reply(u.scout, fromScout, "team")).rejects.toThrow(/Not allowed/);
    await expect(reply(u.coach, fromScout, "team")).rejects.toThrow(/Not allowed/);
    await expect(reply(u.sporting, fromScout, "everyone")).rejects.toThrow(/Unknown receiver/);
    await expect(reply(u.sporting, fromScout, "team", "  ")).rejects.toThrow(/Write a reply/);
    const toSender = (await inbox(u.scout))[0].id;
    await expect(asUser(db, u.scout2, (q) => q("select set_scout_reply_read($1, $2, true)", [teamId, toSender]), { commit: true })).rejects.toThrow(/Not allowed/);
    await expect(
      asUser(db, u.scout, (q) => q("insert into scout_submission_replies (submission_id, team_id, audience, message) values ($1, $2, 'team', 'x')", [fromScout, teamId])),
    ).rejects.toThrow();
  });

  it("an admin who sends a report gets the reply too", async () => {
    const own = await send(u.admin, "analysis", { message: "Från admin" });
    const id = await reply(u.sporting, own, "sender");
    const mine = (await inbox(u.admin)).find((r) => r.id === id);
    expect(mine?.read).toBe(false);
    expect((await inbox(u.scout)).some((r) => r.id === id)).toBe(false);
  });
});

describe("sending internally", () => {
  const role = async (key: string) => (await db.query<{ id: string }>("select id from staff_roles where club_id = $1 and key = $2", [clubId, key])).rows[0].id;
  const sendTo = (userId: string, roles: string[]) =>
    asUser(
      db,
      userId,
      async (q) =>
        (
          await q<{ id: string }>(
            "select send_scout_submission(p_team_id => $1, p_kind => 'analysis', p_title => 'Internt', p_message => 'Påhittad text', p_recipient_role_ids => $2::uuid[]) as id",
            [teamId, roles],
          )
        ).rows[0].id,
      { commit: true },
    );
  const inbox = (userId: string) =>
    asUser(db, userId, async (q) => (await q<{ submission_id: string; read: boolean }>("select * from my_scout_inbox($1)", [teamId])).rows.map((r) => r.submission_id));

  it("offers the board, the sporting director and the coaching team, never the recruitment team or level 3 outside coaching", async () => {
    const options = await asUser(db, u.scout, async (q) => (await q<{ key: string }>("select key from scout_recipient_options($1)", [clubId])).rows.map((r) => r.key));
    expect(options).toEqual(expect.arrayContaining(["board", "sporting_director", "head_coach", "assistant_coach"]));
    expect(options).not.toContain("recruitment");
    expect(options).not.toContain("medical");
    await expect(sendTo(u.scout, [await role("medical")])).rejects.toThrow(/cannot go there/);
    await expect(sendTo(u.scout, [await role("recruitment")])).rejects.toThrow(/cannot go there/);
    await expect(sendTo(u.scout, [])).rejects.toThrow(/Pick who gets it/);
  });

  it("a report to the head coach reaches the coach, not the sporting director's inbox; the coach answers and the sporting director passes reports on", async () => {
    const toCoach = await sendTo(u.scout, [await role("head_coach")]);
    expect(await inbox(u.coach)).toContain(toCoach);
    expect(await inbox(u.sporting)).not.toContain(toCoach);
    expect(await inbox(u.medical)).toEqual([]);
    const reply = await asUser(db, u.coach, async (q) => (await q<{ id: string }>("select reply_scout_submission($1, $2, 'sender', 'Tack') as id", [teamId, toCoach])).rows[0].id, {
      commit: true,
    });
    expect(reply).toBeTruthy();
    // The sporting director passes their own report on to the coach.
    const toSporting = await sendTo(u.scout2, [await role("sporting_director")]);
    const coachRole = await role("head_coach");
    expect(await inbox(u.coach)).not.toContain(toSporting);
    await expect(
      asUser(db, u.coach, (q) => q("select forward_scout_submission($1, $2, $3::uuid[])", [teamId, toSporting, [coachRole]]), { commit: true }),
    ).rejects.toThrow(/Not allowed/);
    await asUser(db, u.sporting, (q) => q("select forward_scout_submission($1, $2, $3::uuid[])", [teamId, toSporting, [coachRole]]), { commit: true });
    expect(await inbox(u.coach)).toContain(toSporting);
    const forwarded = await asUser(db, u.coach, async (q) =>
      (await q<{ added_by: string }>("select added_by from scout_submission_recipients where submission_id = $1 order by created_at", [toSporting])).rows.map((r) => r.added_by),
    );
    expect(forwarded).toEqual([u.scout2, u.sporting]);
    // The coach sees only that report, not the others.
    const seen = await asUser(db, u.coach, async (q) => (await q<{ id: string }>("select id from scout_submissions")).rows.map((r) => r.id));
    expect(seen.sort()).toEqual([toCoach, toSporting].sort());
  });
});

describe("one person with several roles", () => {
  it("a report sent as a scout to the sporting director reaches the same person as sporting director, and the answer comes back as new", async () => {
    const both = await createUser(db, "both@example.test");
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, both]);
    await setRole(both, "recruitment");
    await db.query(
      "insert into club_member_roles (club_id, user_id, staff_role_id) select $1, $2, id from staff_roles where club_id = $1 and key = 'sporting_director'",
      [clubId, both],
    );
    const sporting = (await db.query<{ id: string }>("select id from staff_roles where club_id = $1 and key = 'sporting_director'", [clubId])).rows[0].id;
    const id = await asUser(
      db,
      both,
      async (q) =>
        (
          await q<{ id: string }>(
            "select send_scout_submission(p_team_id => $1, p_kind => 'analysis', p_title => 'Själv', p_message => 'Påhittad text', p_recipient_role_ids => $2::uuid[]) as id",
            [teamId, [sporting]],
          )
        ).rows[0].id,
      { commit: true },
    );
    const inbox = await asUser(db, both, async (q) => (await q<{ submission_id: string; read: boolean }>("select * from my_scout_inbox($1)", [teamId])).rows);
    expect(inbox.find((r) => r.submission_id === id)?.read).toBe(false);
    const reply = await asUser(db, both, async (q) => (await q<{ id: string }>("select reply_scout_submission($1, $2, 'sender', 'Svar till mig själv') as id", [teamId, id])).rows[0].id, {
      commit: true,
    });
    const read = await asUser(db, both, async (q) => (await q("select 1 from scout_submission_reply_reads where reply_id = $1 and user_id = auth.uid()", [reply])).rowCount);
    expect(read).toBe(0);
  });
});
