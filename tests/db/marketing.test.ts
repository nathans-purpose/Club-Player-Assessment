import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Marknadsföring (TJ, 2026-12-25): the club's admins, the board and the
// Marknadsansvarig make posts and answer comments. Coaches and other clubs see
// nothing. The page can only keep an account in test mode; going live is for
// the server once the real link to Instagram exists.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let otherClubId: string;

const u = {} as Record<"admin" | "board" | "marketing" | "coach" | "outsider", string>;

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
  for (const key of ["admin", "board", "marketing", "coach", "outsider"] as const) u[key] = await createUser(db, `${key}@example.test`);
  clubId = await newClub(u.admin, "reklamklubb");
  for (const id of [u.board, u.marketing, u.coach]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(clubId, u.admin, "head_coach");
  await setRole(clubId, u.board, "board");
  await setRole(clubId, u.marketing, "marketing");
  await setRole(clubId, u.coach, "assistant_coach");
  otherClubId = await newClub(u.outsider, "annanklubb");
});

afterAll(async () => {
  await drop?.();
});

const addPost = (who: string, club: string) =>
  asUser(db, who, (q) =>
    q("insert into marketing_posts (club_id, kind, caption) values ($1, 'image', 'Matchdag!') returning id", [club]),
  );

describe("marketing", () => {
  it("is a part new clubs have, and existing ones got", async () => {
    const { rows } = await db.query<{ features: string[] }>("select features from clubs where id = $1", [clubId]);
    expect(rows[0].features).toContain("marketing");
  });

  it("lets admins, the board and the Marknadsansvarig work with posts", async () => {
    for (const who of [u.admin, u.board, u.marketing]) {
      await expect(addPost(who, clubId)).resolves.toBeTruthy();
    }
  });

  it("keeps coaches and other clubs out", async () => {
    await expect(addPost(u.coach, clubId)).rejects.toThrow(/row-level security/);
    await expect(addPost(u.outsider, clubId)).rejects.toThrow(/row-level security/);
    await asUser(db, u.admin, (q) => q("insert into marketing_posts (club_id, kind) values ($1, 'story')", [clubId]), { commit: true });
    const seen = await asUser(db, u.coach, (q) => q("select id from marketing_posts where club_id = $1", [clubId]));
    expect(seen.rows).toHaveLength(0);
    const theirs = await asUser(db, u.outsider, (q) => q("select id from marketing_posts where club_id = $1", [clubId]));
    expect(theirs.rows).toHaveLength(0);
  });

  it("keeps the account in test mode from the page", async () => {
    await expect(
      asUser(db, u.marketing, (q) =>
        q("insert into marketing_accounts (club_id, platform, handle) values ($1, 'instagram', 'reklamklubb')", [clubId]),
      ),
    ).resolves.toBeTruthy();
    await expect(
      asUser(db, u.admin, (q) =>
        q("insert into marketing_accounts (club_id, platform, handle, mode) values ($1, 'instagram', 'reklamklubb', 'live')", [clubId]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asUser(db, u.admin, (q) => q("insert into marketing_accounts (club_id, platform, handle) values ($1, 'instagram', 'två ord')", [clubId])),
    ).rejects.toThrow(/check constraint/);
  });

  it("ties comments to a post of the same club", async () => {
    const post = (
      await asUser(db, u.admin, (q) => q<{ id: string }>("insert into marketing_posts (club_id, kind) values ($1, 'image') returning id", [clubId]), {
        commit: true,
      })
    ).rows[0].id;
    await expect(
      asUser(db, u.board, (q) =>
        q("insert into marketing_comments (club_id, post_id, author, body) values ($1, $2, 'anna', 'Vi kommer!')", [clubId, post]),
      ),
    ).resolves.toBeTruthy();
    await expect(
      asUser(db, u.outsider, (q) =>
        q("insert into marketing_comments (club_id, post_id, author, body) values ($1, $2, 'anna', 'Hej')", [otherClubId, post]),
      ),
    ).rejects.toThrow();
  });

  it("needs a time for a planned post and at most ten files", async () => {
    await expect(
      asUser(db, u.admin, (q) => q("insert into marketing_posts (club_id, kind, status) values ($1, 'image', 'scheduled')", [clubId])),
    ).rejects.toThrow(/check constraint/);
    const eleven = JSON.stringify(Array.from({ length: 11 }, () => ({ path: "x", type: "image/jpeg" })));
    await expect(
      asUser(db, u.admin, (q) => q("insert into marketing_posts (club_id, kind, media) values ($1, 'carousel', $2)", [clubId, eleven])),
    ).rejects.toThrow(/check constraint/);
  });
});
