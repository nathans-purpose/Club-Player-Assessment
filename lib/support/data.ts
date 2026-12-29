import "server-only";
import type { createClient } from "@/lib/supabase/server";

// Meddelanden från Regia (TJ, 2026-12-29): conversations between Regia's
// administrators and one person. The database lets only that person and the
// administrators read them (support_conversations / support_messages).

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type SupportConversation = {
  id: string;
  userId: string;
  subject: string;
  errorReportId: string | null;
  contactRequestId: string | null;
  createdBy: string | null;
  assignedTo: string | null;
  createdAt: string;
  lastMessageAt: string;
  closedAt: string | null;
  userUnread: boolean;
  adminUnread: boolean;
};

export type SupportMessage = {
  id: string;
  authorId: string | null;
  fromAdmin: boolean;
  authorName: string | null;
  body: string;
  createdAt: string;
};

const SELECT =
  "id, user_id, subject, error_report_id, contact_request_id, created_by, assigned_to, created_at, last_message_at, closed_at, user_unread, admin_unread";

const toConversation = (r: Record<string, unknown>): SupportConversation => ({
  id: r.id as string,
  userId: r.user_id as string,
  subject: r.subject as string,
  errorReportId: (r.error_report_id as string | null) ?? null,
  contactRequestId: (r.contact_request_id as string | null) ?? null,
  createdBy: (r.created_by as string | null) ?? null,
  assignedTo: (r.assigned_to as string | null) ?? null,
  createdAt: r.created_at as string,
  lastMessageAt: r.last_message_at as string,
  closedAt: (r.closed_at as string | null) ?? null,
  userUnread: Boolean(r.user_unread),
  adminUnread: Boolean(r.admin_unread),
});

/** The signed-in person's own conversations with Regia, newest first. */
export async function loadMySupport(supabase: Supabase, userId: string): Promise<SupportConversation[]> {
  const { data } = await supabase
    .from("support_conversations")
    .select(SELECT)
    .eq("user_id", userId)
    .order("last_message_at", { ascending: false })
    .limit(50);
  return (data ?? []).map(toConversation);
}

/** How many of the person's own conversations with Regia have something new. */
export async function mySupportUnread(supabase: Supabase, userId: string): Promise<number> {
  const { count } = await supabase
    .from("support_conversations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("user_unread", true);
  return count ?? 0;
}

/** Every conversation, for the administrators' page. */
export async function loadAllSupport(supabase: Supabase): Promise<SupportConversation[]> {
  const { data } = await supabase.from("support_conversations").select(SELECT).order("last_message_at", { ascending: false }).limit(300);
  return (data ?? []).map(toConversation);
}

export async function loadSupportMessages(supabase: Supabase, conversationId: string): Promise<SupportMessage[]> {
  const { data } = await supabase
    .from("support_messages")
    .select("id, author_id, from_admin, author_name, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at")
    .limit(500);
  return (data ?? []).map((m) => ({
    id: m.id as string,
    authorId: (m.author_id as string | null) ?? null,
    fromAdmin: Boolean(m.from_admin),
    authorName: (m.author_name as string | null) ?? null,
    body: m.body as string,
    createdAt: m.created_at as string,
  }));
}

/** The newest message of each given conversation, for the list's preview line. */
export async function loadSupportPreviews(supabase: Supabase, ids: string[]): Promise<Map<string, SupportMessage>> {
  const out = new Map<string, SupportMessage>();
  if (!ids.length) return out;
  const { data } = await supabase
    .from("support_messages")
    .select("id, conversation_id, author_id, from_admin, author_name, body, created_at")
    .in("conversation_id", ids)
    .order("created_at", { ascending: false })
    .limit(600);
  for (const m of data ?? []) {
    const key = m.conversation_id as string;
    if (out.has(key)) continue;
    out.set(key, {
      id: m.id as string,
      authorId: (m.author_id as string | null) ?? null,
      fromAdmin: Boolean(m.from_admin),
      authorName: (m.author_name as string | null) ?? null,
      body: m.body as string,
      createdAt: m.created_at as string,
    });
  }
  return out;
}

export type PlatformPerson = { userId: string; name: string; clubs: string[] };

const toPerson = (r: { user_id: string; full_name: string; clubs: string[] | null }): PlatformPerson => ({
  userId: r.user_id,
  name: r.full_name,
  clubs: r.clubs ?? [],
});

/** People with an account, by name or club, for administrators. Never an address. */
export async function searchPeople(supabase: Supabase, query: string): Promise<PlatformPerson[]> {
  const { data } = await supabase.rpc("platform_people", { p_query: query });
  return ((data ?? []) as { user_id: string; full_name: string; clubs: string[] | null }[]).map(toPerson);
}

export async function loadPeopleById(supabase: Supabase, ids: string[]): Promise<Map<string, PlatformPerson>> {
  if (!ids.length) return new Map();
  const { data } = await supabase.rpc("platform_people_by_id", { p_user_ids: [...new Set(ids)] });
  return new Map(((data ?? []) as { user_id: string; full_name: string; clubs: string[] | null }[]).map((r) => [r.user_id, toPerson(r)]));
}

/** Website requests whose address has an account in Regia: request id → account. */
export async function loadRequestAccounts(supabase: Supabase): Promise<Map<string, string>> {
  const { data } = await supabase.rpc("platform_request_accounts");
  return new Map(((data ?? []) as { request_id: string; user_id: string }[]).map((r) => [r.request_id, r.user_id]));
}
