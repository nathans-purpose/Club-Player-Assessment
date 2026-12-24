import "server-only";
import { notFound } from "next/navigation";
import { type ClubContext, requireClubMember } from "@/lib/assessment/data";
import { type BoardAccess, loadBoardAccess } from "@/lib/board/data";
import { isStaffArea, type StaffArea } from "@/lib/playing-idea/staff";
import { isEngagement, isPayPeriod, type Pay, type StaffPerson } from "./model";

type Supabase = ClubContext["supabase"];

/** Personal is read like Styrelse: the board, and the roles the club lets read it. Others get a 404. */
export async function requireStaffList(clubId: string): Promise<ClubContext & { access: BoardAccess }> {
  const context = await requireClubMember(clubId);
  const access = await loadBoardAccess(clubId);
  if (!access.read) notFound();
  return { ...context, access };
}

export type StaffRoleOption = { id: string; name: string; area: StaffArea | null };

/**
 * Everyone on the club's staff: members with their account's name and their
 * role, and the people the board added by hand. Never anyone's address. The
 * pay is asked for only for the board; the database refuses it to others too.
 */
export async function loadStaff(supabase: Supabase, clubId: string, { withPay }: { withPay: boolean }) {
  const [{ data: members }, { data: rows }, { data: roles }, pay] = await Promise.all([
    supabase.from("club_members").select("user_id, staff_roles(id, name, area)").eq("club_id", clubId),
    supabase
      .from("club_staff")
      .select("id, user_id, name, staff_role_id, title, started_on, ended_on, engagement, extent, contract_until, note")
      .eq("club_id", clubId),
    supabase.from("staff_roles").select("id, name, area, sort_order").eq("club_id", clubId).order("sort_order"),
    withPay ? supabase.from("club_staff_pay").select("staff_id, amount, period, note").eq("club_id", clubId) : Promise.resolve({ data: [] }),
  ]);
  const ids = (members ?? []).map((m) => m.user_id as string);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || null]));
  const roleOptions: StaffRoleOption[] = (roles ?? []).map((r) => ({
    id: r.id as string,
    name: r.name as string,
    area: isStaffArea(r.area) ? r.area : null,
  }));
  const roleById = new Map(roleOptions.map((r) => [r.id, r]));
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
    const role = m.staff_roles as unknown as { id: string; name: string; area: string } | null;
    const userId = m.user_id as string;
    return {
      ...details(byUser.get(userId)),
      userId,
      name: names.get(userId) || role?.name || "Ledare",
      roleName: role?.name ?? null,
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
        area: role?.area ?? null,
        roleId: role?.id ?? null,
      };
    });
  return { people: [...fromMembers, ...byHand], roles: roleOptions };
}
