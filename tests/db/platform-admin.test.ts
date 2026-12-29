import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { DEFAULT_CATEGORIES, DEFAULT_FORMATIONS, DEFAULT_PHASES } from "../../lib/onboarding/defaults";
import { asUser, createTestDatabase, createUser } from "./helpers";

// Adminsidan för hela Regia: admin/superadmin, cases with owners and a log,
// club invitations, visits into a club, and the cookieless statistics.

let db: Client;
let drop: () => Promise<void>;
let clubId: string;
const u = {} as Record<"superadmin" | "admin" | "coach" | "medical" | "invited" | "outsider", string>;

const createClub = (q: Client["query"], name: string, slug: string) =>
  q(`select create_club($1, $2, $3, $4, $5, $6, $7, $8, $9) as id`, [
    name,
    slug,
    "Herr A",
    11,
    false,
    "2027",
    DEFAULT_PHASES,
    JSON.stringify(DEFAULT_FORMATIONS[11].targets),
    JSON.stringify(DEFAULT_CATEGORIES),
  ]);

const count = async (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, async (q) => Number((await q(sql, params)).rows[0].n));

beforeAll(async () => {
  ({ db, drop } = await createTestDatabase({ clubSignupOpen: false }));
  u.superadmin = await createUser(db, "super@example.test", "Superadmin");
  u.admin = await createUser(db, "admin@example.test", "Admin Person");
  u.coach = await createUser(db, "coach@example.test", "Tränare");
  u.medical = await createUser(db, "medical@example.test", "Läkare");
  u.invited = await createUser(db, "invited@example.test", "Inbjuden");
  u.outsider = await createUser(db, "outsider@example.test", "Utomstående");
  await db.query("insert into platform_admins (user_id, role) values ($1, 'superadmin'), ($2, 'admin')", [
    u.superadmin,
    u.admin,
  ]);
  clubId = await asUser(db, u.superadmin, async (q) => (await createClub(q, "Hjälp IF", "hjalp-if")).rows[0].id, {
    commit: true,
  });
  // The superadmin created the club for the test; hand it to the coach.
  await db.query("insert into club_members (club_id, user_id, role) values ($1, $2, 'admin')", [clubId, u.coach]);
  await db.query("delete from club_members where club_id = $1 and user_id = $2", [clubId, u.superadmin]);
  const { rows } = await db.query("select id from staff_roles where club_id = $1 and key = 'medical'", [clubId]);
  await db.query("insert into club_members (club_id, user_id, role, staff_role_id) values ($1, $2, 'leader', $3)", [
    clubId,
    u.medical,
    rows[0]?.id ?? null,
  ]);
  await db.query("select submit_contact_request('Karin', 'karin@example.test', 'Hagaby BK', 'Vi vill testa')");
});

afterAll(async () => {
  await drop?.();
});

describe("admin levels", () => {
  it("knows who is superadmin", async () => {
    const is = (user: string) =>
      asUser(db, user, async (q) => (await q("select is_platform_superadmin() as v")).rows[0].v);
    expect(await is(u.superadmin)).toBe(true);
    expect(await is(u.admin)).toBe(false);
    expect(await is(u.coach)).toBe(false);
  });

  it("lets only the superadmin add administrators", async () => {
    await expect(
      asUser(db, u.admin, (q) => q("select add_platform_admin('outsider@example.test')")),
    ).rejects.toThrow(/not_allowed/);
    await asUser(db, u.superadmin, (q) => q("select add_platform_admin('outsider@example.test')"), { commit: true });
    expect(await count(u.admin, "select count(*) as n from platform_admin_list()")).toBe(3);
    await asUser(db, u.superadmin, (q) => q("select remove_platform_admin($1)", [u.outsider]), { commit: true });
    expect(await count(u.outsider, "select count(*) as n from platform_admin_list()")).toBe(0);
  });
});

describe("cases", () => {
  it("gives a request to an administrator and logs it", async () => {
    await asUser(
      db,
      u.superadmin,
      (q) => q("update contact_requests set assigned_to = $1, status = 'contacted'", [u.admin]),
      { commit: true },
    );
    const { rows } = await db.query("select status, assigned_to, handled_at from contact_requests");
    expect(rows[0]).toEqual(expect.objectContaining({ status: "contacted", assigned_to: u.admin }));
    expect(rows[0].handled_at).not.toBeNull();
    const log = await asUser(db, u.admin, async (q) =>
      (await q("select summary from platform_audit_log where subject_type = 'contact_request' order by at")).rows.map(
        (r) => r.summary,
      ),
    );
    expect(log).toEqual(
      expect.arrayContaining([
        "Ny förfrågan från Hagaby BK",
        "gav förfrågan från Hagaby BK till Admin Person",
        "markerade förfrågan från Hagaby BK som kontaktad",
      ]),
    );
  });

  it("refuses an owner who is not an administrator", async () => {
    await expect(
      asUser(db, u.superadmin, (q) => q("update contact_requests set assigned_to = $1", [u.coach])),
    ).rejects.toThrow(/not_an_admin/);
  });

  it("shows the whole log only to the superadmin", async () => {
    await asUser(db, u.superadmin, (q) => q("select add_platform_admin('outsider@example.test')"), { commit: true });
    await asUser(db, u.superadmin, (q) => q("select remove_platform_admin($1)", [u.outsider]), { commit: true });
    expect(await count(u.superadmin, "select count(*) as n from platform_audit_log where subject_type = 'admin'")).toBeGreaterThan(0);
    expect(await count(u.admin, "select count(*) as n from platform_audit_log where subject_type = 'admin'")).toBe(0);
    expect(await count(u.coach, "select count(*) as n from platform_audit_log")).toBe(0);
  });
});

describe("club invitations", () => {
  let token: string;

  it("lets an invited person create one club while sign-up is closed", async () => {
    token = await asUser(
      db,
      u.admin,
      async (q) =>
        (
          await q(
            "insert into platform_club_invites (club_name, contact_name, email, created_by) values ('Nya IF', 'Inbjuden', 'invited@example.test', $1) returning token",
            [u.admin],
          )
        ).rows[0].token,
      { commit: true },
    );
    const preview = (user: string) =>
      asUser(db, user, async (q) => (await q("select state from club_invite_preview($1)", [token])).rows[0]?.state);
    expect(await preview(u.outsider)).toBe("wrong_email");
    expect(await preview(u.invited)).toBe("ok");
    expect(await asUser(db, u.invited, async (q) => (await q("select can_create_club() as v")).rows[0].v)).toBe(false);
    await asUser(db, u.invited, (q) => q("select claim_club_invite($1)", [token]), { commit: true });
    expect(await asUser(db, u.invited, async (q) => (await q("select can_create_club() as v")).rows[0].v)).toBe(true);
    const newClub = await asUser(db, u.invited, async (q) => (await createClub(q, "Nya IF", "nya-if")).rows[0].id, {
      commit: true,
    });
    const { rows } = await db.query("select club_id from platform_club_invites where token = $1", [token]);
    expect(rows[0].club_id).toBe(newClub);
    expect(await asUser(db, u.invited, async (q) => (await q("select can_create_club() as v")).rows[0].v)).toBe(false);
  });

  it("hides invitations from everyone but administrators", async () => {
    expect(await count(u.invited, "select count(*) as n from platform_club_invites")).toBe(0);
    expect(await count(u.admin, "select count(*) as n from platform_club_invites")).toBe(1);
  });
});

describe("visiting a club", () => {
  it("is only for administrators", async () => {
    await expect(asUser(db, u.outsider, (q) => q("select start_support_visit($1)", [clubId]))).rejects.toThrow(
      /not_allowed/,
    );
  });

  it("makes the administrator a temporary club admin without staff roles", async () => {
    await asUser(db, u.admin, (q) => q("select start_support_visit($1)", [clubId]), { commit: true });
    const as = (sql: string) => asUser(db, u.admin, async (q) => (await q(sql, [clubId])).rows[0].v);
    expect(await as("select is_club_admin($1) as v")).toBe(true);
    expect(await as("select is_board($1) as v")).toBe(false);
    expect(await as("select has_staff_area($1, array['medical']) as v")).toBe(false);
    // Even a staff role set on them by mistake gives nothing.
    const { rows } = await db.query("select id from staff_roles where club_id = $1 and key = 'board'", [clubId]);
    await db.query("insert into club_member_roles (club_id, user_id, staff_role_id) values ($1, $2, $3)", [
      clubId,
      u.admin,
      rows[0].id,
    ]);
    expect(await as("select is_board($1) as v")).toBe(false);
    await db.query("delete from club_member_roles where user_id = $1", [u.admin]);
  });

  it("can't give itself more rights", async () => {
    await expect(
      asUser(db, u.admin, (q) =>
        q("update club_members set support_until = null where club_id = $1 and user_id = $2", [clubId, u.admin]),
      ),
    ).rejects.toThrow(/support_visit_only/);
  });

  it("is hidden from the club's member lists but shown to its admins as a visit", async () => {
    expect(await count(u.coach, "select count(*) as n from club_members where club_id = $1", [clubId])).toBe(2);
    expect(await count(u.coach, "select count(*) as n from club_support_visits where club_id = $1", [clubId])).toBe(1);
    expect(await count(u.medical, "select count(*) as n from club_support_visits where club_id = $1", [clubId])).toBe(0);
  });

  it("ends when the administrator leaves, with a note", async () => {
    await asUser(db, u.admin, (q) => q("select end_support_visit($1, 'Rättade en roll')", [clubId]), { commit: true });
    expect(await asUser(db, u.admin, async (q) => (await q("select is_club_member($1) as v", [clubId])).rows[0].v)).toBe(
      false,
    );
    const { rows } = await db.query("select note, ended_at from club_support_visits");
    expect(rows[0].note).toBe("Rättade en roll");
    expect(rows[0].ended_at).not.toBeNull();
  });

  it("stops counting when the time runs out", async () => {
    await asUser(db, u.admin, (q) => q("select start_support_visit($1)", [clubId]), { commit: true });
    await db.query("set session_replication_role = replica");
    await db.query("update club_members set support_until = now() - interval '1 minute' where user_id = $1", [u.admin]);
    await db.query("set session_replication_role = origin");
    expect(await asUser(db, u.admin, async (q) => (await q("select is_club_admin($1) as v", [clubId])).rows[0].v)).toBe(
      false,
    );
    // Also the club's teams close at once, before the visit is cleared away.
    expect(
      await asUser(db, u.admin, async (q) =>
        (await q("select count(*)::int as n from teams t where t.club_id = $1 and can_read_team(t.id)", [clubId])).rows[0].n,
      ),
    ).toBe(0);
    const clubs = await asUser(db, u.admin, async (q) => (await q("select * from platform_clubs()")).rows, {
      commit: true,
    });
    expect(clubs.find((c) => c.id === clubId)).toEqual(
      expect.objectContaining({ members: 2, has_leaders: true, visiting_until: null }),
    );
    expect(await count(u.admin, "select count(*) as n from club_support_visits where ended_at is null")).toBe(0);
  });
});

describe("statistics", () => {
  it("counts website visitors without keeping who they are", async () => {
    await asUser(
      db,
      null,
      async (q) => {
        await q("select record_site_view('1.2.3.4', 'UA', '/valkommen', 'google.com', 'mobile', 'SE')");
        await q("select record_site_view('1.2.3.4', 'UA', '/sa-fungerar-det', null, 'mobile', 'SE')");
        await q("select record_site_view('5.6.7.8', 'UA', '/valkommen', null, 'desktop', 'NO')");
        await q("select record_site_event('5.6.7.8', 'UA', 'contact_open')");
      },
      { commit: true },
    );
    const { rows } = await db.query("select visitor from site_views");
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.visitor))).toBe(true);
    // Time on a page: never more than has passed since the view began, and a later, longer report wins.
    await db.query("update site_views set at = now() - interval '1 minute'");
    const { rows: views } = await db.query("select id from site_views limit 1");
    await asUser(db, null, async (q) => {
      await q("select record_site_duration($1, 20000)", [views[0].id]);
      await q("select record_site_duration($1, 5000)", [views[0].id]);
      await q("select record_site_duration($1, 999999)", [views[0].id]);
    }, { commit: true });
    const { rows: timed } = await db.query("select duration_ms from site_views where id = $1", [views[0].id]);
    expect(timed[0].duration_ms).toBeGreaterThanOrEqual(60000);
    expect(timed[0].duration_ms).toBeLessThan(70000);
    await expect(count(u.coach, "select count(*) as n from site_views")).rejects.toThrow(/permission denied/);
    const stats = await asUser(db, u.superadmin, async (q) => (await q("select site_stats(now() - interval '1 day') as s")).rows[0].s);
    expect(stats).toEqual(expect.objectContaining({ visitors: 2, views: 3, contact_open: 1 }));
    expect(await asUser(db, u.admin, async (q) => (await q("select site_stats(now() - interval '1 day') as s")).rows[0].s)).toBeNull();
  });

  it("counts use of the app per role, only for the club's own people", async () => {
    await asUser(db, u.medical, (q) => q("select record_app_view($1, 'trupp', 'trupp/lagbild', 'mobile')", [clubId]), {
      commit: true,
    });
    await asUser(db, u.outsider, (q) => q("select record_app_view($1, 'trupp', 'trupp', 'mobile')", [clubId]), {
      commit: true,
    });
    await asUser(db, u.coach, (q) => q("select record_info_open($1, 'Taktik')", [clubId]), { commit: true });
    const stats = await asUser(db, u.superadmin, async (q) => (await q("select app_usage_stats(now() - interval '1 day') as s")).rows[0].s);
    expect(stats.views).toBe(1);
    expect(stats.roles).toEqual([expect.objectContaining({ section: "trupp", n: 1 })]);
    expect(stats.info).toEqual([{ tip: "Taktik", n: 1 }]);
  });
});

describe("activity for the overview", () => {
  it("gives administrators totals only", async () => {
    const a = await asUser(db, u.admin, async (q) => (await q("select platform_activity() as a")).rows[0].a);
    expect(a.users).toBeGreaterThan(0);
    expect(a.weeks).toHaveLength(8);
    expect(await asUser(db, u.coach, async (q) => (await q("select platform_activity() as a")).rows[0].a)).toBeNull();
  });
});
