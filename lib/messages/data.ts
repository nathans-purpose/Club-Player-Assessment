import "server-only";
import type { ClubContext } from "@/lib/assessment/data";
import { t } from "@/lib/i18n";
import { mentionPages, type MentionPage, type MentionPlayer } from "./tokens";
import type { MenuItem } from "@/lib/navigation/menu";
import { staffAccess } from "@/lib/staff-tabs/access";
import { personReach, type Reach } from "./access";
import { mySupportUnread } from "@/lib/support/data";

type Supabase = ClubContext["supabase"];

export type Person = { id: string; name: string; role: string | null };
export type ThreadSummary = {
  id: string;
  subject: string | null;
  /** Everyone in it but me. */
  people: Person[];
  lastAt: string;
  preview: string | null;
  previewBy: string | null;
  unread: boolean;
};
export type Message = { id: string; authorId: string | null; body: string; createdAt: string };

/** The club's staff with an account, by the name each chose; never an address. */
export async function loadPeople(supabase: Supabase, clubId: string): Promise<Person[]> {
  const [{ data: members }, { data: extra }] = await Promise.all([
    supabase.from("club_members").select("user_id, staff_roles!club_members_staff_role_fk(name)").eq("club_id", clubId),
    supabase.from("club_member_roles").select("user_id, staff_roles(name)").eq("club_id", clubId),
  ]);
  const ids = (members ?? []).map((m) => m.user_id as string);
  const { data: profiles } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.full_name as string | null)?.trim() || null]));
  const extraNames = new Map<string, string[]>();
  for (const r of extra ?? []) {
    const name = (r.staff_roles as unknown as { name: string } | null)?.name;
    if (name) extraNames.set(r.user_id as string, [...(extraNames.get(r.user_id as string) ?? []), name]);
  }
  return (members ?? [])
    .map((m) => {
      const id = m.user_id as string;
      const main = (m.staff_roles as unknown as { name: string } | null)?.name ?? null;
      const role = [main, ...(extraNames.get(id) ?? [])].filter(Boolean).join(" · ") || null;
      return { id, name: names.get(id) || t("messages.noName", "Ledare utan namn"), role };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));
}

/** The players a member can name with @: every team they may open, the team shown when there are several. */
export async function loadMentionPlayers(context: ClubContext): Promise<MentionPlayer[]> {
  const teamIds = context.teams.map((tm) => tm.id);
  if (!teamIds.length) return [];
  const { data } = await context.supabase
    .from("players")
    .select("id, full_name, shirt_number, team_id, is_active")
    .in("team_id", teamIds)
    .eq("is_active", true)
    .order("full_name");
  const teamName = new Map(context.teams.map((tm) => [tm.id, tm.name]));
  const several = teamIds.length > 1;
  return (data ?? []).map((p) => ({
    id: p.id as string,
    name: (p.full_name as string).trim(),
    number: (p.shirt_number as string | null) ?? null,
    team: several ? (teamName.get(p.team_id as string) ?? null) : null,
  }));
}

/** The pages a member can point to with #, from their own menu (Fler sidor too). */
export function loadMentionPages(menu: { main: MenuItem[]; more: MenuItem[] } | null | undefined): MentionPage[] {
  return mentionPages([...(menu?.main ?? []), ...(menu?.more ?? [])], t);
}

/** My conversations in the club, newest first. */
export async function loadThreads(supabase: Supabase, clubId: string, userId: string, people: Person[]): Promise<ThreadSummary[]> {
  const { data: threads } = await supabase
    .from("message_threads")
    .select("id, subject, last_message_at, message_thread_members(user_id, last_read_at)")
    .eq("club_id", clubId)
    .order("last_message_at", { ascending: false })
    .limit(100);
  const rows = threads ?? [];
  if (!rows.length) return [];
  // The newest message of each: one query, newest first, the first per thread wins.
  const { data: latest } = await supabase
    .from("messages")
    .select("thread_id, author_id, body, created_at")
    .in(
      "thread_id",
      rows.map((r) => r.id as string),
    )
    .order("created_at", { ascending: false })
    .limit(500);
  const newest = new Map<string, { author_id: string | null; body: string }>();
  for (const m of latest ?? []) if (!newest.has(m.thread_id as string)) newest.set(m.thread_id as string, m as { author_id: string | null; body: string });
  const byId = new Map(people.map((p) => [p.id, p]));
  return rows.map((r) => {
    const members = (r.message_thread_members ?? []) as { user_id: string; last_read_at: string }[];
    const me = members.find((m) => m.user_id === userId);
    const last = newest.get(r.id as string);
    return {
      id: r.id as string,
      subject: (r.subject as string | null) ?? null,
      people: members
        .filter((m) => m.user_id !== userId)
        .map((m) => byId.get(m.user_id) ?? { id: m.user_id, name: t("messages.formerMember", "Tidigare ledare"), role: null }),
      lastAt: r.last_message_at as string,
      preview: last?.body ?? null,
      previewBy: last?.author_id ?? null,
      unread: Boolean(me && last && last.author_id !== userId && (r.last_message_at as string) > me.last_read_at),
    };
  });
}

export async function loadMessages(supabase: Supabase, threadId: string): Promise<Message[]> {
  const { data } = await supabase
    .from("messages")
    .select("id, author_id, body, created_at")
    .eq("thread_id", threadId)
    .order("created_at")
    .limit(500);
  return (data ?? []).map((m) => ({
    id: m.id as string,
    authorId: (m.author_id as string | null) ?? null,
    body: m.body as string,
    createdAt: m.created_at as string,
  }));
}

/** How many conversations have something I haven't read: the number on Meddelanden in the menu. */
export async function unreadCount(supabase: Supabase, clubId: string, userId: string): Promise<number> {
  const { data } = await supabase
    .from("message_threads")
    .select("last_message_at, message_thread_members!inner(user_id, last_read_at)")
    .eq("club_id", clubId)
    .eq("message_thread_members.user_id", userId)
    .limit(200);
  const club = (data ?? []).filter((r) => {
    const me = ((r.message_thread_members ?? []) as { last_read_at: string }[])[0];
    return me && (r.last_message_at as string) > me.last_read_at;
  }).length;
  // Meddelanden från Regia count too.
  return club + (await mySupportUnread(supabase, userId));
}

/** What the signed-in member may open from a message: the parts of their own menu. */
export function readerReach(
  nav: { menu: { main: MenuItem[]; more: MenuItem[] }; areas: readonly string[]; isAdmin: boolean } | null | undefined,
  hasTeam: boolean,
): Reach {
  const items = new Set<MenuItem>([...(nav?.menu.main ?? []), ...(nav?.menu.more ?? [])]);
  const access = staffAccess((nav?.areas ?? []) as Parameters<typeof staffAccess>[0], nav?.isAdmin ?? false);
  return { items, opponents: hasTeam && access.opponents };
}

/** Each given person's reach on the team on screen, from their roles; people outside the club are left out. */
export async function loadPeopleReach(context: ClubContext, userIds: string[]): Promise<Map<string, Reach>> {
  const out = new Map<string, Reach>();
  if (!userIds.length || !context.team) return out;
  const { data } = await context.supabase.rpc("message_people_reach", {
    p_club_id: context.club.id,
    p_team_id: context.team.id,
    p_user_ids: userIds,
  });
  for (const r of (data ?? []) as { user_id: string; is_admin: boolean; areas: string[] | null; reaches_team: boolean }[]) {
    out.set(r.user_id, personReach({ isAdmin: r.is_admin, areas: r.areas ?? [], reachesTeam: r.reaches_team, features: context.club.features }));
  }
  return out;
}

export type Request = {
  id: string;
  threadId: string;
  assigneeId: string | null;
  task: string;
  dueOn: string | null;
  createdBy: string | null;
  doneAt: string | null;
  doneBy: string | null;
};

const REQUEST_SELECT = "id, thread_id, assignee_id, task, due_on, created_by, done_at, done_by";
const toRequest = (r: Record<string, unknown>): Request => ({
  id: r.id as string,
  threadId: r.thread_id as string,
  assigneeId: (r.assignee_id as string | null) ?? null,
  task: r.task as string,
  dueOn: (r.due_on as string | null) ?? null,
  createdBy: (r.created_by as string | null) ?? null,
  doneAt: (r.done_at as string | null) ?? null,
  doneBy: (r.done_by as string | null) ?? null,
});

/** The förfrågningar in one conversation. */
export async function loadThreadRequests(supabase: Supabase, threadId: string): Promise<Request[]> {
  const { data } = await supabase.from("message_requests").select(REQUEST_SELECT).eq("thread_id", threadId).order("created_at");
  return (data ?? []).map(toRequest);
}

/** Open förfrågningar in the club that the member is asked to do, or has asked someone else to do; nearest date first. */
export async function loadOpenRequests(supabase: Supabase, clubId: string, userId: string): Promise<{ toDo: Request[]; waiting: Request[] }> {
  const { data } = await supabase
    .from("message_requests")
    .select(`${REQUEST_SELECT}, message_threads!inner(club_id)`)
    .eq("message_threads.club_id", clubId)
    .is("done_at", null)
    .or(`assignee_id.eq.${userId},created_by.eq.${userId}`)
    .order("due_on", { nullsFirst: false })
    .limit(100);
  const rows = (data ?? []).map(toRequest);
  return {
    toDo: rows.filter((r) => r.assigneeId === userId),
    waiting: rows.filter((r) => r.createdBy === userId && r.assigneeId !== userId),
  };
}
