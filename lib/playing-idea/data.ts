import "server-only";
import { cookies } from "next/headers";
import { ROLE_COOKIE } from "@/lib/home/summary";
import type { ClubContext } from "@/lib/assessment/data";
import { isAttributeKey, isPositionGroup, type AttributeKey, type Importance, type PositionGroup } from "./attributes";
import type { Answers } from "./questions";
import { actingRoles, isPart, ownParts, roleChoices, writableParts, isStaffArea, isStaffLevel, type MaxLevel, type Part, type StaffArea, type StaffRole } from "./staff";

type Supabase = ClubContext["supabase"];

export type AnswerMeta = { authorId: string; maxLevel: MaxLevel };
export type Note = { id: string; part: Part; body: string; authorId: string; maxLevel: MaxLevel };

export type Staff = {
  roles: StaffRole[];
  /** The signed-in member's main role; null when they have none. */
  me: StaffRole | null;
  /** Every role the signed-in member holds, the main role first (TJ, 2026-12-25: one person can be several roles). */
  mine: StaffRole[];
  /** The roles Identitet lets them fill in as now: one area's at a time, see actingRoles(). */
  acting: StaffRole[];
  /** The areas they can switch between in Identitet; more than one only with roles in several areas. */
  choices: { area: StaffArea; name: string }[];
  members: {
    userId: string;
    name: string;
    isAdmin: boolean;
    /** The main role. */
    roleId: string | null;
    /** Further roles, beside the main role. */
    extraRoleIds: string[];
  }[];
  /** part → role ids that may read it. */
  rules: Record<Part, string[]>;
  /** part → may the author hide single answers further. */
  mayRestrict: Record<Part, boolean>;
};

const emptyByPart = <T,>(make: () => T) =>
  Object.fromEntries((["club_line", "goals", "finance", "squad", "game", "physical"] as Part[]).map((p) => [p, make()])) as Record<
    Part,
    T
  >;

export async function loadStaff(context: Pick<ClubContext, "supabase" | "userId" | "club">): Promise<Staff> {
  const { supabase, userId, club } = context;
  const [{ data: roleRows }, { data: memberRows }, { data: extraRows }, { data: ruleRows }, { data: partRows }] = await Promise.all([
    supabase.from("staff_roles").select("id, key, name, level, area").eq("club_id", club.id).order("sort_order").order("name"),
    supabase.from("club_members").select("user_id, role, staff_role_id").eq("club_id", club.id),
    supabase.from("club_member_roles").select("user_id, staff_role_id").eq("club_id", club.id),
    supabase.from("visibility_rules").select("part, staff_role_id").eq("club_id", club.id),
    supabase.from("visibility_parts").select("part, author_may_restrict").eq("club_id", club.id),
  ]);

  const roles: StaffRole[] = (roleRows ?? []).flatMap((r) =>
    isStaffLevel(r.level) && isStaffArea(r.area)
      ? [{ id: r.id as string, key: (r.key as string | null) ?? null, name: r.name as string, level: r.level, area: r.area }]
      : [],
  );
  const ids = (memberRows ?? []).map((m) => m.user_id as string);
  const { data: profiles } = ids.length
    ? await supabase.from("profiles").select("id, full_name").in("id", ids)
    : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, p.full_name as string | null]));

  const rules = emptyByPart<string[]>(() => []);
  for (const r of ruleRows ?? []) if (isPart(r.part)) rules[r.part].push(r.staff_role_id as string);
  const mayRestrict = emptyByPart(() => false);
  for (const p of partRows ?? []) if (isPart(p.part)) mayRestrict[p.part] = Boolean(p.author_may_restrict);

  const extras = new Map<string, string[]>();
  for (const r of extraRows ?? []) extras.set(r.user_id as string, [...(extras.get(r.user_id as string) ?? []), r.staff_role_id as string]);
  const myRoleId = (memberRows ?? []).find((m) => m.user_id === userId)?.staff_role_id as string | null | undefined;
  const mine = [
    ...roles.filter((r) => r.id === myRoleId),
    ...roles.filter((r) => r.id !== myRoleId && (extras.get(userId) ?? []).includes(r.id)),
  ];
  // The same choice as "Byt roll" on Hem, so Hem and Identitet agree.
  const chosenArea = (await cookies()).get(`${ROLE_COOKIE}-${club.id}`)?.value;
  return {
    roles,
    acting: actingRoles(mine, chosenArea),
    choices: roleChoices(mine),
    // Without a main role, the first further role stands in as main.
    me: mine[0] ?? null,
    mine,
    members: (memberRows ?? [])
      .map((m) => ({
        userId: m.user_id as string,
        // Someone who hasn't chosen a name yet shows as their role, never their address.
        name: names.get(m.user_id as string) || roles.find((r) => r.id === m.staff_role_id)?.name || "Ledare",
        isAdmin: m.role === "admin",
        roleId: (m.staff_role_id as string | null) ?? null,
        extraRoleIds: (extras.get(m.user_id as string) ?? []).filter((id) => id !== m.staff_role_id),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "sv")),
    rules,
    mayRestrict,
  };
}

/** The answers and notes the signed-in member may read (the database filters the rest). */
export async function loadPlayingIdea(supabase: Supabase, teamId: string) {
  const [{ data: answerRows }, { data: noteRows }] = await Promise.all([
    supabase.from("playing_idea_answers").select("question_key, value, author_id, max_level").eq("team_id", teamId),
    supabase
      .from("playing_idea_notes")
      .select("id, part, body, author_id, max_level, sort_order, created_at")
      .eq("team_id", teamId)
      .order("sort_order")
      .order("created_at"),
  ]);
  const answers: Answers = {};
  const meta: Record<string, AnswerMeta> = {};
  for (const row of answerRows ?? []) {
    answers[row.question_key as string] = row.value as string;
    meta[row.question_key as string] = { authorId: row.author_id as string, maxLevel: (row.max_level as MaxLevel) ?? null };
  }
  const notes: Note[] = (noteRows ?? []).flatMap((n) =>
    isPart(n.part)
      ? [{ id: n.id as string, part: n.part, body: n.body as string, authorId: n.author_id as string, maxLevel: (n.max_level as MaxLevel) ?? null }]
      : [],
  );
  return { answers, meta, notes };
}

export type StoredProfile = Record<PositionGroup, Partial<Record<AttributeKey, Importance>>>;

export async function loadStoredProfile(supabase: Supabase, teamId: string): Promise<StoredProfile | null> {
  const { data } = await supabase.from("position_profiles").select("position_group, attribute_key, importance").eq("team_id", teamId);
  if (!data || data.length === 0) return null;
  const profile = { GK: {}, CB: {}, FB: {}, CM: {}, W: {}, ST: {} } as StoredProfile;
  for (const row of data) {
    if (isPositionGroup(row.position_group) && isAttributeKey(row.attribute_key) && (row.importance === 2 || row.importance === 3)) {
      profile[row.position_group][row.attribute_key] = row.importance;
    }
  }
  return profile;
}

/** The roles someone in the club holds, for writableParts(). */
export function heldRoles(staff: Staff): StaffRole[] {
  return staff.roles.filter((r) => staff.members.some((m) => m.roleId === r.id || m.extraRoleIds.includes(r.id)));
}

/** The parts the signed-in member fills in (see writableParts). */
export function myWritableParts(context: Pick<ClubContext, "role">, staff: Staff): Part[] {
  return writableParts({ myRole: staff.acting, isAdmin: context.role === "admin", heldRoles: heldRoles(staff) });
}

/**
 * "Fyller i som" in Identitet's heading: the person's roles that fill in a
 * part, one per area, and the one in use. Null with fewer than two.
 */
export function identityRoleSwitch(clubId: string, staff: Staff) {
  const current = staff.acting[0]?.area;
  if (!current) return null;
  const choices = staff.choices.filter((c) => c.area === current || ownParts(staff.mine.filter((r) => r.area === c.area)).length > 0);
  return choices.length > 1 ? { clubId, current, choices } : null;
}

/** The person's other role that fills in a part they only read in the role in use, for "Fyll i som …". */
export function otherRoleFor(staff: Staff, part: Part): { area: StaffArea; name: string } | null {
  const role = staff.mine.find((r) => !staff.acting.includes(r) && ownParts(r).includes(part));
  return role ? { area: role.area, name: role.name } : null;
}

/** Display names of the people who wrote answers, for "Ifyllt av". */
export function authorName(staff: Staff, userId: string): string {
  const member = staff.members.find((m) => m.userId === userId);
  if (!member) return "Okänd";
  const role = staff.roles.find((r) => r.id === member.roleId);
  return role && role.name !== member.name ? `${member.name}, ${role.name}` : member.name;
}
