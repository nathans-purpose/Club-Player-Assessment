import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Kalender: own entries are the author's alone, team entries the team's,
// board entries the board's (and those the club lets read Styrelse).
// Training is added only by those who plan training.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let otherClubId: string;

const u = {} as Record<"admin" | "coach" | "medical" | "board" | "outsider", string>;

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
  u.admin = await createUser(db, "admin@example.test");
  u.coach = await createUser(db, "coach@example.test");
  u.medical = await createUser(db, "medical@example.test");
  u.board = await createUser(db, "board@example.test");
  u.outsider = await createUser(db, "out@example.test");
  clubId = await newClub(u.admin, "kalenderklubb");
  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  for (const id of [u.coach, u.medical, u.board]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.admin, "head_coach");
  await setRole(clubId, u.coach, "head_coach");
  await setRole(clubId, u.medical, "medical");
  await setRole(clubId, u.board, "board");
  otherClubId = await newClub(u.outsider, "annanklubb");
});

afterAll(async () => {
  await drop?.();
});

const titles = (userId: string) =>
  asUser(db, userId, async (q) => (await q<{ title: string }>("select title from calendar_entries order by title")).rows.map((r) => r.title));

describe("calendar entries", () => {
  it("lets a coach add team training, and keeps own reminders private", async () => {
    await asUser(
      db,
      u.coach,
      async (q) => {
        await q(
          `insert into calendar_entries (club_id, team_id, kind, title, on_date, audience, planned_on)
           values ($1, $2, 'training', 'Träning', '2027-04-07', 'team', '2027-04-06')`,
          [clubId, teamId],
        );
        await q("insert into calendar_entries (club_id, kind, title, on_date) values ($1, 'reminder', 'Ring domaren', '2027-04-08')", [clubId]);
      },
      { commit: true },
    );
    expect(await titles(u.coach)).toEqual(["Ring domaren", "Träning"]);
    expect(await titles(u.medical)).toEqual(["Träning"]);
    expect(await titles(u.outsider)).toEqual([]);
  });

  it("keeps training to those who plan it", async () => {
    await expect(
      asUser(db, u.medical, (q) =>
        q("insert into calendar_entries (club_id, team_id, kind, title, on_date, audience) values ($1, $2, 'training', 'Träning', '2027-04-09', 'team')", [
          clubId,
          teamId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("lets only the author change an own entry", async () => {
    const changed = await asUser(db, u.medical, async (q) => (await q("update calendar_entries set title = 'X' where title = 'Ring domaren'")).rowCount);
    expect(changed).toBe(0);
  });

  it("keeps board entries to the board", async () => {
    await asUser(
      db,
      u.board,
      (q) => q("insert into calendar_entries (club_id, kind, title, on_date, audience) values ($1, 'other', 'Budgetgenomgång', '2027-04-10', 'board')", [clubId]),
      { commit: true },
    );
    expect(await titles(u.board)).toContain("Budgetgenomgång");
    expect(await titles(u.coach)).not.toContain("Budgetgenomgång");
    await expect(
      asUser(db, u.coach, (q) =>
        q("insert into calendar_entries (club_id, kind, title, on_date, audience) values ($1, 'other', 'Försök', '2027-04-10', 'board')", [clubId]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("refuses an entry in another club", async () => {
    await expect(
      asUser(db, u.coach, (q) => q("insert into calendar_entries (club_id, kind, title, on_date) values ($1, 'note', 'Nej', '2027-04-10')", [otherClubId])),
    ).rejects.toThrow(/row-level security/);
  });
});
