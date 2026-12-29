import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Förfrågningar in Meddelanden (TJ, 2026-12-29): only the conversation's
// people see one, only the writer of a message makes it one and only to
// someone in the conversation, and only the one asked or the one asking marks
// it Klar. message_people_reach() tells the writer each recipient's roles and
// whether they reach the team, for people of the writer's own club only.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let otherTeamId: string;
let threadId: string;
let messageId: string;
const requestId = randomUUID();

const u = {} as Record<"admin" | "coach" | "medical" | "board" | "outsider", string>;

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  u.admin = await createUser(db, "admin@example.test", "Ada Admin");
  u.coach = await createUser(db, "coach@example.test", "Cia Coach");
  u.medical = await createUser(db, "medical@example.test", "Mia Med");
  u.board = await createUser(db, "board@example.test", "Bo Board");
  u.outsider = await createUser(db, "out@example.test", "Otto Out");
  clubId = await asUser(
    db,
    u.admin,
    async (q) => (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Förfrågan FC', 'forfragan', $1) returning id", [u.admin])).rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.medical, u.board]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  const setRole = (userId: string, key: string) =>
    db.query(
      `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3) where club_id = $1 and user_id = $2`,
      [clubId, userId, key],
    );
  await setRole(u.coach, "head_coach");
  await setRole(u.medical, "medical");
  await setRole(u.board, "board");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  otherTeamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Dam') returning id", [clubId])).rows[0].id;
  // The board member reaches only Dam.
  await db.query("update club_members set all_teams = false where club_id = $1 and user_id = $2", [clubId, u.board]);
  await db.query("insert into team_access (club_id, team_id, user_id) values ($1, $2, $3)", [clubId, otherTeamId, u.board]);
  await asUser(db, u.outsider, (q) => q("insert into clubs (name, slug, created_by) values ('Annan', 'annan-fr', $1)", [u.outsider]), { commit: true });

  threadId = await asUser(
    db,
    u.coach,
    async (q) => (await q<{ id: string }>("select public.start_message_thread($1, $2, null, 'Kan du kolla Adam?') as id", [clubId, [u.medical]])).rows[0].id,
    { commit: true },
  );
  messageId = (await db.query<{ id: string }>("select id from messages where thread_id = $1", [threadId])).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

const requests = (userId: string) =>
  asUser(db, userId, async (q) => (await q<{ task: string; done_at: string | null }>("select task, done_at from message_requests")).rows);

describe("message requests", () => {
  it("is made by the message's writer, to someone in the conversation", async () => {
    // Not by the one who didn't write it.
    await expect(
      asUser(db, u.medical, (q) => q("select public.add_message_request($1, $2, $3, 'Bedöm Adam', null)", [randomUUID(), messageId, u.medical])),
    ).rejects.toThrow(/not your message/);
    // Not to someone outside the conversation.
    await expect(
      asUser(db, u.coach, (q) => q("select public.add_message_request($1, $2, $3, 'Bedöm Adam', null)", [randomUUID(), messageId, u.board])),
    ).rejects.toThrow(/not in the conversation/);
    // Not straight into the table.
    await expect(
      asUser(db, u.coach, (q) =>
        q("insert into message_requests (id, message_id, thread_id, assignee_id, task) values ($1, $2, $3, $4, 'X')", [randomUUID(), messageId, threadId, u.medical]),
      ),
    ).rejects.toThrow();
    await asUser(db, u.coach, (q) => q("select public.add_message_request($1, $2, $3, 'Bedöm Adam', '2027-01-02')", [requestId, messageId, u.medical]), {
      commit: true,
    });
    // One per message.
    await expect(
      asUser(db, u.coach, (q) => q("select public.add_message_request($1, $2, $3, 'Igen', null)", [randomUUID(), messageId, u.medical])),
    ).rejects.toThrow();
  });

  it("is seen only by the conversation's people", async () => {
    expect(await requests(u.coach)).toHaveLength(1);
    expect(await requests(u.medical)).toHaveLength(1);
    expect(await requests(u.board)).toHaveLength(0);
    expect(await requests(u.admin)).toHaveLength(0);
    expect(await requests(u.outsider)).toHaveLength(0);
  });

  it("is marked Klar by the one asked or the one asking, and no one else", async () => {
    await expect(asUser(db, u.board, (q) => q("select public.set_message_request_done($1, true)", [requestId]))).rejects.toThrow(/not yours/);
    await asUser(db, u.medical, (q) => q("select public.set_message_request_done($1, true)", [requestId]), { commit: true });
    const done = await requests(u.coach);
    expect(done[0].done_at).not.toBeNull();
    const by = (await db.query<{ done_by: string }>("select done_by from message_requests where id = $1", [requestId])).rows[0].done_by;
    expect(by).toBe(u.medical);
    await asUser(db, u.coach, (q) => q("select public.set_message_request_done($1, false)", [requestId]), { commit: true });
    expect((await requests(u.medical))[0].done_at).toBeNull();
  });

  it("tells the writer each recipient's roles and team reach, within the club only", async () => {
    const reach = (userId: string, team: string) =>
      asUser(db, userId, async (q) =>
        (
          await q<{ user_id: string; is_admin: boolean; areas: string[]; reaches_team: boolean }>(
            "select * from public.message_people_reach($1, $2, $3) order by user_id",
            [clubId, team, [u.admin, u.medical, u.board, u.outsider]],
          )
        ).rows,
      );
    const rows = await reach(u.coach, teamId);
    const of = (id: string) => rows.find((r) => r.user_id === id);
    expect(rows).toHaveLength(3);
    expect(of(u.outsider)).toBeUndefined();
    expect(of(u.admin)).toMatchObject({ is_admin: true, reaches_team: true });
    expect(of(u.medical)).toMatchObject({ is_admin: false, areas: ["medical"], reaches_team: true });
    expect(of(u.board)).toMatchObject({ areas: ["board"], reaches_team: false });
    expect((await reach(u.coach, otherTeamId)).find((r) => r.user_id === u.board)?.reaches_team).toBe(true);
    // Someone outside the club learns nothing.
    expect(await reach(u.outsider, teamId)).toHaveLength(0);
  });

  it("keeps a read-only copy that only the conversation reads, written only with one's own message", async () => {
    const key = `match:${randomUUID()}`;
    const insert = (userId: string, message: string) =>
      asUser(db, userId, (q) =>
        q("insert into message_snapshots (message_id, thread_id, attachment_key, data, created_by) values ($1, $2, $3, '{\"title\":\"Match\"}', $4)", [
          message,
          threadId,
          key,
          userId,
        ]),
      );
    // Not with someone else's message.
    await expect(insert(u.medical, messageId)).rejects.toThrow();
    await asUser(
      db,
      u.coach,
      (q) =>
        q("insert into message_snapshots (message_id, thread_id, attachment_key, data, created_by) values ($1, $2, $3, '{\"title\":\"Match\"}', $4)", [
          messageId,
          threadId,
          key,
          u.coach,
        ]),
      { commit: true },
    );
    const seen = (userId: string) => asUser(db, userId, async (q) => (await q("select 1 from message_snapshots")).rowCount);
    expect(await seen(u.medical)).toBe(1);
    expect(await seen(u.board)).toBe(0);
    expect(await seen(u.outsider)).toBe(0);
  });
});
