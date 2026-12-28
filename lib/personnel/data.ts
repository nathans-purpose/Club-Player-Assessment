import "server-only";
import { notFound } from "next/navigation";
import { type ClubContext, requireClubMember } from "@/lib/assessment/data";
import { type BoardAccess, loadBoardAccess } from "@/lib/board/data";
import { isStaffArea, type StaffArea } from "@/lib/playing-idea/staff";
import { isEngagement, isPayPeriod, type Pay, type StaffPerson } from "./model";
import type { OrgMemberRow, OrgUnitRow } from "./org";

type Supabase = ClubContext["supabase"];

/** Personal is read like Styrelse: the board, and the roles the club lets read it. Others get a 404. */
export async function requireStaffList(clubId: string): Promise<ClubContext & { access: BoardAccess }> {
  const context = await requireClubMember(clubId);
  const access = await loadBoardAccess(clubId);
  if (!access.read) notFound();
  return { ...context, access };
}

export type StaffRoleOption = { id: string; name: string; area: StaffArea | null; key: string | null };

/**
 * Everyone on the club's staff: members with their account's name and their
 * role, and the people the board added by hand. Never anyone's address. The
 * pay is asked for only for the board; the database refuses it to others too.
 */
export async function loadStaff(supabase: Supabase, clubId: string, { withPay }: { withPay: boolean }) {
  const [{ data: members }, { data: rows }, { data: roles }, pay, { data: extraRoles }] = await Promise.all([
    supabase.from("club_members").select("user_id, staff_roles!club_members_staff_role_fk(id, name, area, key)").eq("club_id", clubId),
    supabase
      .from("club_staff")
      .select("id, user_id, name, staff_role_id, title, started_on, ended_on, engagement, extent, contract_until, note")
      .eq("club_id", clubId),
    supabase.from("staff_roles").select("id, name, area, key, sort_order").eq("club_id", clubId).order("sort_order"),
    withPay ? supabase.from("club_staff_pay").select("staff_id, amount, period, note").eq("club_id", clubId) : Promise.resolve({ data: [] }),
    supabase.from("club_member_roles").select("user_id, staff_role_id").eq("club_id", clubId),
  ]);
  const ids = (members ?? []).map((m) => m.user_id as string);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || null]));
  const roleOptions: StaffRoleOption[] = (roles ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    area: isStaffArea(r.area) ? r.area : null,
    key: (r.key as string | null) ?? null,
  }));
  const roleById = new Map(roleOptions.map((r) => [r.id, r]));
  // Further roles beside the main one (one person can hold several), named after it.
  const extraNames = new Map<string, string[]>();
  for (const r of extraRoles ?? []) {
    const name = roleById.get(r.staff_role_id as string)?.name;
    if (name) extraNames.set(r.user_id as string, [...(extraNames.get(r.user_id as string) ?? []), name]);
  }
  const pays = new Map(
    (pay.data ?? []).flatMap((p): [string, Pay][] =>
      isPayPeriod(p.period) ? [[p.staff_id as string, { amount: Number(p.amount), period: p.period, note: (p.note as string | null) ?? null }]] : [],
    ),
  );

  type Row = NonNullable<typeof rows>[number];
  const details = (row: Row | undefined) => ({
    id: (row?.id as string | undefined) ?? null,
    title: (row?.title as string | null) ?? null,
    startedOn: (row?.started_on as string | null) ?? null,
    endedOn: (row?.ended_on as string | null) ?? null,
    engagement: isEngagement(row?.engagement) ? row.engagement : null,
    extent: (row?.extent as string | null) ?? null,
    contractUntil: (row?.contract_until as string | null) ?? null,
    note: (row?.note as string | null) ?? null,
    pay: row ? (pays.get(row.id as string) ?? null) : null,
  });

  const byUser = new Map((rows ?? []).filter((r) => r.user_id).map((r) => [r.user_id as string, r]));
  const fromMembers: StaffPerson[] = (members ?? []).map((m) => {
    const role = m.staff_roles as unknown as { id: string; name: string; area: string; key: string | null } | null;
    const userId = m.user_id as string;
    return {
      ...details(byUser.get(userId)),
      userId,
      name: names.get(userId) || role?.name || "Ledare",
      roleName: [role?.name, ...(extraNames.get(userId) ?? [])].filter(Boolean).join(" · ") || null,
      roleKey: role?.key ?? null,
      area: role && isStaffArea(role.area) ? role.area : null,
      roleId: null,
    };
  });
  const memberIds = new Set(ids);
  const byHand: StaffPerson[] = (rows ?? [])
    .filter((r) => !r.user_id || !memberIds.has(r.user_id as string))
    .map((r) => {
      const role = r.staff_role_id ? roleById.get(r.staff_role_id as string) : undefined;
      return {
        ...details(r),
        userId: null,
        name: (r.name as string | null) ?? "Tidigare ledare",
        roleName: role?.name ?? null,
        roleKey: role?.key ?? null,
        area: role?.area ?? null,
        roleId: role?.id ?? null,
      };
    });
  return { people: [...fromMembers, ...byHand], roles: roleOptions };
}

/** The organisation chart's groups and who sits in them. */
export async function loadOrg(supabase: Supabase, clubId: string): Promise<{ units: OrgUnitRow[]; members: OrgMemberRow[] }> {
  const [{ data: units }, { data: members }] = await Promise.all([
    supabase.from("club_org_units").select("id, parent_id, parent_member_id, name, sort_order").eq("club_id", clubId),
    supabase.from("club_org_members").select("id, unit_id, user_id, staff_id, is_lead, title, sort_order").eq("club_id", clubId),
  ]);
  return {
    units: (units ?? []).map((u) => ({
      id: u.id as string,
      parentId: (u.parent_id as string | null) ?? null,
      parentMemberId: (u.parent_member_id as string | null) ?? null,
      name: u.name as string,
      sortOrder: Number(u.sort_order ?? 0),
    })),
    members: (members ?? []).map((m) => ({
      id: m.id as string,
      unitId: m.unit_id as string,
      personKey: m.user_id ? `u-${m.user_id as string}` : `s-${m.staff_id as string}`,
      isLead: Boolean(m.is_lead),
      title: (m.title as string | null) ?? null,
      sortOrder: Number(m.sort_order ?? 0),
    })),
  };
}
