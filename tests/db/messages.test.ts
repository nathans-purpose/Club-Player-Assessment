import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Meddelanden: only the people in a conversation read and write it, a
// conversation stays within one club, and each person marks only their own
// "read up to here".

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;
let threadId: string;

const u = {} as Record<"admin" | "coach" | "scout" | "medical" | "outsider", string>;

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
  u.admin = await createUser(db, "admin@example.test", "Ada Admin");
  u.coach = await createUser(db, "coach@example.test", "Cia Coach");
  u.scout = await createUser(db, "scout@example.test", "Sam Scout");
  u.medical = await createUser(db, "medical@example.test", "Mia Med");
  u.outsider = await createUser(db, "out@example.test", "Otto Out");
  clubId = await newClub(u.admin, "meddelandeklubb");
  for (const id of [u.coach, u.scout, u.medical]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  otherClubId = await newClub(u.outsider, "annanklubb");
});

afterAll(async () => {
  await drop?.();
});

const bodies = (userId: string) =>
  asUser(db, userId, async (q) => (await q<{ body: string }>("select body from messages order by created_at, body")).rows.map((r) => r.body));

describe("messages", () => {
  it("starts a conversation that only its people read", async () => {
    threadId = await asUser(
      db,
      u.coach,
      async (q) =>
        (
          await q<{ id: string }>("select public.start_message_thread($1, $2, 'Matchrapport', 'Kan du skriva en rapport?') as id", [
            clubId,
            [u.scout],
          ])
        ).rows[0].id,
      { commit: true },
    );
    expect(await bodies(u.coach)).toEqual(["Kan du skriva en rapport?"]);
    expect(await bodies(u.scout)).toEqual(["Kan du skriva en rapport?"]);
    expect(await bodies(u.medical)).toEqual([]);
    expect(await bodies(u.admin)).toEqual([]);
    expect(await bodies(u.outsider)).toEqual([]);
    const members = await asUser(db, u.scout, async (q) => (await q("select user_id from message_thread_members where thread_id = $1", [threadId])).rowCount);
    expect(members).toBe(2);
  });

  it("lets the people in it answer, and no one else", async () => {
    await asUser(db, u.scout, (q) => q("insert into messages (thread_id, author_id, body) values ($1, $2, 'Klart i kväll')", [threadId, u.scout]), {
      commit: true,
    });
    expect(await bodies(u.coach)).toEqual(["Kan du skriva en rapport?", "Klart i kväll"]);
    await expect(
      asUser(db, u.medical, (q) => q("insert into messages (thread_id, author_id, body) values ($1, $2, 'Hej')", [threadId, u.medical])),
    ).rejects.toThrow();
    // Not in someone else's name either.
    await expect(
      asUser(db, u.coach, (q) => q("insert into messages (thread_id, author_id, body) values ($1, $2, 'Låtsas')", [threadId, u.scout])),
    ).rejects.toThrow();
  });

  it("keeps track of what each has read, and only one's own", async () => {
    const readAt = (userId: string) =>
      asUser(
        db,
        userId,
        async (q) =>
          (await q<{ unread: boolean }>(
            `select t.last_message_at > m.last_read_at as unread from message_threads t
             join message_thread_members m on m.thread_id = t.id and m.user_id = $1 where t.id = $2`,
            [userId, threadId],
          )).rows[0].unread,
      );
    expect(await readAt(u.coach)).toBe(true);
    expect(await readAt(u.scout)).toBe(false);
    await asUser(db, u.coach, (q) => q("update message_thread_members set last_read_at = now() where thread_id = $1 and user_id = $2", [threadId, u.coach]), {
      commit: true,
    });
    expect(await readAt(u.coach)).toBe(false);
    const changed = await asUser(db, u.coach, async (q) =>
      (await q("update message_thread_members set last_read_at = 'epoch' where thread_id = $1 and user_id = $2", [threadId, u.scout])).rowCount,
    );
    expect(changed).toBe(0);
  });

  it("only reaches people in the same club", async () => {
    await expect(
      asUser(db, u.coach, (q) => q("select public.start_message_thread($1, $2, null, 'Hej')", [clubId, [u.outsider]])),
    ).rejects.toThrow(/not in the club/);
    await expect(
      asUser(db, u.coach, (q) => q("select public.start_message_thread($1, $2, null, 'Hej')", [otherClubId, [u.outsider]])),
    ).rejects.toThrow(/not a member/);
    await expect(asUser(db, u.coach, (q) => q("select public.start_message_thread($1, $2, null, 'Hej')", [clubId, [u.coach]]))).rejects.toThrow(
      /no recipients/,
    );
    await expect(asUser(db, u.coach, (q) => q("insert into message_threads (club_id) values ($1)", [clubId]))).rejects.toThrow();
  });

  it("closes the conversation to someone who leaves the club", async () => {
    await db.query("delete from club_members where club_id = $1 and user_id = $2", [clubId, u.scout]);
    expect(await bodies(u.scout)).toEqual([]);
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, u.scout]);
  });
});
