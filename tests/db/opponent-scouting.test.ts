import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Opponent scouting: live reports from the stand. Who reads and writes them,
// and that the phone may send the same data again and again.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
let teamId: string;
let otherTeamId: string;
let matchId: string;

const u = {} as Record<"admin" | "coach" | "analyst" | "scout" | "sporting" | "board" | "medical" | "fitness" | "outsider", string>;

async function setRole(userId: string, key: string) {
  await db.query(
    `update club_members set staff_role_id = (select id from staff_roles where club_id = $1 and key = $3)
     where club_id = $1 and user_id = $2`,
    [clubId, userId, key],
  );
}

const reportId = randomUUID();
const events = [randomUUID(), randomUUID(), randomUUID()];

const head = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: reportId,
    team_id: teamId,
    opponent: "IK Påhittad",
    against: "Annat FF",
    played_on: "2026-09-01",
    match_id: null,
    half_minutes: 45,
    status: "live",
    ...over,
  });

const sync = (report: string, rows: unknown[], deleted: string[] = []) => [report, JSON.stringify(rows), deleted];
const SYNC = "select sync_opponent_report($1::jsonb, $2::jsonb, $3::uuid[])";

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase());
  for (const key of Object.keys({ admin: 1, coach: 1, analyst: 1, scout: 1, sporting: 1, board: 1, medical: 1, fitness: 1, outsider: 1 })) {
    u[key as keyof typeof u] = await createUser(db, `${key}@example.test`);
  }
  clubId = await asUser(
    db,
    u.admin,
    async (q) =>
      (await q<{ id: string }>("insert into clubs (name, slug, created_by) values ('Testklubb', 'testklubb', $1) returning id", [u.admin]))
        .rows[0].id,
    { commit: true },
  );
  for (const id of [u.coach, u.analyst, u.scout, u.sporting, u.board, u.medical, u.fitness]) {
    await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'leader')", [clubId, id]);
  }
  await setRole(u.analyst, "recruitment");
  await setRole(u.scout, "recruitment");
  await setRole(u.sporting, "sporting_director");
  await setRole(u.board, "board");
  await setRole(u.medical, "marketing");
  await setRole(u.fitness, "finance");

  teamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Herr') returning id", [clubId])).rows[0].id;
  otherTeamId = (await db.query<{ id: string }>("insert into teams (club_id, name) values ($1, 'Dam') returning id", [clubId])).rows[0].id;
  const seasonId = (await db.query<{ id: string }>("insert into seasons (team_id, label) values ($1, '2026') returning id", [teamId])).rows[0].id;
  matchId = (
    await db.query<{ id: string }>("insert into season_matches (season_id, opponent) values ($1, 'IK Påhittad') returning id", [seasonId])
  ).rows[0].id;
});

afterAll(async () => {
  await drop?.();
});

describe("live reports", () => {
  it("the scout sends a report with taps, and sending the same again changes nothing", async () => {
    const rows = [
      { id: events[0], half: 1, second: 125, kind: "team", tag: "long_balls", label: "Långbollar" },
      { id: events[1], half: 1, second: 600, kind: "player", tag: "runs_wide", label: "Springer på kanten", shirt: 7 },
      { id: events[2], half: 2, second: 300, kind: "sub", shirt: 7, shirt_in: 17 },
    ];
    await asUser(
      db,
      u.scout,
      async (q) => {
        await q(SYNC, sync(head(), rows));
        await q(SYNC, sync(head(), rows));
        const { rows: saved } = await q("select kind, shirt, shirt_in from opponent_report_events order by half, second");
        expect(saved).toEqual([
          { kind: "team", shirt: null, shirt_in: null },
          { kind: "player", shirt: 7, shirt_in: null },
          { kind: "sub", shirt: 7, shirt_in: 17 },
        ]);
      },
      { commit: true },
    );
  });

  it("a tap removed on the phone is removed, and a changed one is updated", async () => {
    await asUser(
      db,
      u.scout,
      async (q) => {
        await q(SYNC, sync(head({ match_id: matchId }), [{ id: events[1], half: 1, second: 600, kind: "player", tag: "fast", label: "Snabb", shirt: 9 }], [events[0]]));
        const { rows } = await q<{ id: string; shirt: number | null; tag: string | null }>(
          "select id, shirt, tag from opponent_report_events order by half, second",
        );
        expect(rows.map((r) => r.id)).toEqual([events[1], events[2]]);
        expect(rows[0]).toMatchObject({ shirt: 9, tag: "fast" });
        const { rows: r } = await q("select match_id from opponent_reports");
        expect(r).toEqual([{ match_id: matchId }]);
      },
      { commit: true },
    );
  });

  it("coaches, the recruitment team and the sporting director read it; board, marketing and Ekonom do not", async () => {
    for (const who of [u.coach, u.analyst, u.sporting, u.admin]) {
      const { rows } = await asUser(db, who, (q) => q("select id from opponent_report_events"));
      expect(rows).toHaveLength(2);
    }
    for (const who of [u.board, u.medical, u.fitness, u.outsider]) {
      const { rows } = await asUser(db, who, (q) => q("select id from opponent_reports"));
      expect(rows).toHaveLength(0);
    }
  });

  it("other roles cannot write a report", async () => {
    for (const who of [u.medical, u.outsider]) {
      await expect(asUser(db, who, (q) => q(SYNC, sync(head({ id: randomUUID() }), [])))).rejects.toThrow();
    }
  });

  it("a report cannot be moved to another team or linked to another team's match", async () => {
    await expect(asUser(db, u.coach, (q) => q(SYNC, sync(head({ team_id: otherTeamId }), [])))).rejects.toThrow();
    await expect(
      asUser(db, u.coach, (q) => q(SYNC, sync(head({ id: randomUUID(), team_id: otherTeamId, match_id: matchId }), []))),
    ).rejects.toThrow(/another team/);
  });

  it("a tap's id from another report is never taken over", async () => {
    const other = randomUUID();
    await asUser(db, u.coach, async (q) => {
      await q(SYNC, sync(head({ id: other }), [{ id: events[2], half: 1, second: 1, kind: "note", note: "kapad" }]));
      const { rows } = await q("select report_id, kind from opponent_report_events where id = $1", [events[2]]);
      expect(rows).toEqual([{ report_id: reportId, kind: "sub" }]);
    });
  });

  it("keeps phases (tempo, formation …) and asks for their value", async () => {
    await asUser(db, u.analyst, async (q) => {
      await q(SYNC, sync(head(), [{ id: randomUUID(), half: 1, second: 0, kind: "phase", tag: "formation:custom", label: "5-4-1" }]));
      const { rows } = await q("select label from opponent_report_events where kind = 'phase'");
      expect(rows).toEqual([{ label: "5-4-1" }]);
    });
    await expect(
      asUser(db, u.analyst, (q) => q(SYNC, sync(head(), [{ id: randomUUID(), half: 1, second: 0, kind: "phase" }]))),
    ).rejects.toThrow(/check constraint/);
  });

  it("asks for a shirt number on player taps", async () => {
    await expect(
      asUser(db, u.scout, (q) => q(SYNC, sync(head(), [{ id: randomUUID(), half: 1, second: 1, kind: "player", tag: "fast" }]))),
    ).rejects.toThrow(/check constraint/);
  });

  it("removes reports on matches more than 12 months old", async () => {
    await asUser(db, u.scout, async (q) => {
      await q(SYNC, sync(head({ id: randomUUID(), played_on: "2020-05-01" }), []));
      const { rows } = await q<{ n: number }>("select purge_old_opponent_reports($1) as n", [teamId]);
      expect(rows[0].n).toBe(1);
      const left = await q("select id from opponent_reports");
      expect(left.rows).toHaveLength(1);
    });
    const { rows } = await asUser(db, u.medical, (q) => q<{ n: number }>("select purge_old_opponent_reports($1) as n", [teamId]));
    expect(rows[0].n).toBe(0);
  });
});

describe("own buttons", () => {
  it("the scout adds the club's own button; the board cannot", async () => {
    await asUser(db, u.scout, (q) => q("insert into opponent_buttons (team_id, kind, label) values ($1, 'team', 'Kort hörna')", [teamId]), {
      commit: true,
    });
    await expect(
      asUser(db, u.board, (q) => q("insert into opponent_buttons (team_id, kind, label) values ($1, 'team', 'Annat')", [teamId])),
    ).rejects.toThrow();
    const { rows } = await asUser(db, u.analyst, (q) => q("select label from opponent_buttons"));
    expect(rows).toEqual([{ label: "Kort hörna" }]);
  });
});
