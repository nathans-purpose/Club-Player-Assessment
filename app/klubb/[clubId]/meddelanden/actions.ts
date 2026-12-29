"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { loadMentionPages, loadMentionPlayers, loadPeopleReach, readerReach } from "@/lib/messages/data";
import { loadAttachables, type Attachable } from "@/lib/messages/attachments";
import { buildSnapshot } from "@/lib/messages/snapshots";
import { ATTACHMENT_KIND_LABEL, canOpenAttachment } from "@/lib/messages/access";
import { attachmentToken, encodeBody, parseAttachmentKey, requestToken } from "@/lib/messages/tokens";
import { loadClubNav } from "@/lib/navigation/data";

// Meddelanden (TJ, 2026-12-28): start a conversation, write in one, mark it read.
// The database lets only the conversation's people read or write it.

export type MessageResult = { ok: true; threadId: string } | { ok: false; message: string };

const FAILED = { ok: false, message: "Det gick inte att skicka. Försök igen." } as const;

const picked = z.array(z.object({ shown: z.string().min(2).max(90), token: z.string().min(5).max(220) })).max(50);
const text = z.string().trim().max(3000);
const attachments = z.array(z.string().max(120)).max(10).default([]);
/** A förfrågan (TJ, 2026-12-29): who is asked, what to do, by when. */
const request = z
  .object({
    assignee: z.string().uuid(),
    task: z.string().trim().min(1).max(200),
    dueOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .default(null),
  })
  .nullable()
  .default(null);
type RequestInput = z.infer<typeof request>;
/** Attachments also sent as a read-only copy ("Skicka som bild"), for those who can't open them. */
const snapshots = z.array(z.string().max(120)).max(10).default([]);

/** The text as it is stored: picked names and written-out ones become links the writer may give. */
async function encode(clubId: string, body: string, picks: z.infer<typeof picked>, attached: string[], req: RequestInput) {
  const context = await loadClubContext(clubId);
  if (!context) return null;
  const [players, nav] = await Promise.all([loadMentionPlayers(context), loadClubNav(clubId)]);
  const pages = loadMentionPages(nav?.menu);
  // A picked link is only kept if it is one of the writer's own players or pages.
  const allowed = new Set([
    ...players.map((p) => `p:${p.id}`),
    ...pages.map((p) => `s:${p.path}`),
  ]);
  const safe = picks.filter((p) => {
    const m = /\((p|s):([^)]+)\)$/.exec(p.token);
    return m && allowed.has(`${m[1]}:${m[2]}`);
  });
  // Attachments the writer may send: the plans and tactics they can open on the team on screen.
  const attachables = attached.length ? await loadAttachables(context, readerReach(nav, Boolean(context.team))) : [];
  const chosen = attached.flatMap((key) => attachables.filter((x) => x.key === key));
  const files = chosen.map(attachmentToken);
  const written = encodeBody(body, safe, players, pages).trim();
  const requestId = req ? crypto.randomUUID() : null;
  const full = [requestId && req ? requestToken({ id: requestId, task: req.task }) : null, written, ...new Set(files)].filter(Boolean).join("\n");
  return full ? { context, body: full, requestId, chosen } : null;
}

/** "Skicka som bild": a read-only copy of each chosen attachment, kept with the message. */
async function addSnapshots(
  context: NonNullable<Awaited<ReturnType<typeof loadClubContext>>>,
  threadId: string,
  messageId: string,
  chosen: Attachable[],
  keys: string[],
) {
  const wanted = chosen.filter((a) => keys.includes(a.key));
  if (!wanted.length) return true;
  const built = await Promise.all(wanted.map(async (a) => ({ a, snap: await buildSnapshot(context, a) })));
  const rows = built.flatMap(({ a, snap }) =>
    snap ? [{ message_id: messageId, thread_id: threadId, attachment_key: a.key, data: snap, created_by: context.userId }] : [],
  );
  if (!rows.length) return true;
  const { error } = await context.supabase.from("message_snapshots").insert(rows);
  return !error;
}

/** Makes the message just sent a förfrågan. The database checks it is the writer's and that the one asked is in the conversation. */
async function addRequest(
  supabase: NonNullable<Awaited<ReturnType<typeof loadClubContext>>>["supabase"],
  messageId: string,
  requestId: string,
  req: NonNullable<RequestInput>,
) {
  const { error } = await supabase.rpc("add_message_request", {
    p_id: requestId,
    p_message_id: messageId,
    p_assignee: req.assignee,
    p_task: req.task,
    p_due_on: req.dueOn,
  });
  return !error;
}

export async function startThread(clubId: string, input: unknown): Promise<MessageResult> {
  const parsed = z
    .object({
      recipients: z.array(z.string().uuid()).min(1).max(50),
      subject: z.string().trim().max(80),
      body: text,
      picked,
      attachments,
      request,
      snapshots,
    })
    .safeParse(input);
  if (!isUuid(clubId) || !parsed.success) return { ok: false, message: "Välj minst en mottagare." };
  const req = parsed.data.request;
  if (req && !parsed.data.recipients.includes(req.assignee)) return { ok: false, message: "Den du frågar måste vara med i samtalet." };
  const encoded = await encode(clubId, parsed.data.body, parsed.data.picked, parsed.data.attachments, req);
  if (!encoded) return { ok: false, message: "Skriv något eller bifoga något först." };
  const { data, error } = await encoded.context.supabase.rpc("start_message_thread", {
    p_club_id: clubId,
    p_recipients: parsed.data.recipients,
    p_subject: parsed.data.subject,
    p_body: encoded.body.slice(0, 4000),
  });
  if (error || typeof data !== "string") return FAILED;
  if ((req && encoded.requestId) || parsed.data.snapshots.length) {
    const { data: first } = await encoded.context.supabase
      .from("messages")
      .select("id")
      .eq("thread_id", data)
      .eq("author_id", encoded.context.userId)
      .order("created_at")
      .limit(1)
      .maybeSingle();
    if (!first) return FAILED;
    if (req && encoded.requestId && !(await addRequest(encoded.context.supabase, first.id as string, encoded.requestId, req))) return FAILED;
    if (!(await addSnapshots(encoded.context, data, first.id as string, encoded.chosen, parsed.data.snapshots))) return FAILED;
  }
  revalidatePath(`/klubb/${clubId}/meddelanden`);
  return { ok: true, threadId: data };
}

export async function sendMessage(clubId: string, threadId: string, input: unknown): Promise<MessageResult> {
  const parsed = z.object({ body: text, picked, attachments, request, snapshots }).safeParse(input);
  if (!isUuid(clubId) || !isUuid(threadId) || !parsed.success) return { ok: false, message: "Skriv något först." };
  const req = parsed.data.request;
  const encoded = await encode(clubId, parsed.data.body, parsed.data.picked, parsed.data.attachments, req);
  if (!encoded) return { ok: false, message: "Skriv något eller bifoga något först." };
  const { data: sent, error } = await encoded.context.supabase
    .from("messages")
    .insert({ thread_id: threadId, author_id: encoded.context.userId, body: encoded.body.slice(0, 4000) })
    .select("id")
    .single();
  if (error || !sent) return FAILED;
  if (req && encoded.requestId && !(await addRequest(encoded.context.supabase, sent.id as string, encoded.requestId, req))) {
    return { ok: false, message: "Meddelandet skickades, men förfrågan kunde inte sparas." };
  }
  if (!(await addSnapshots(encoded.context, threadId, sent.id as string, encoded.chosen, parsed.data.snapshots))) {
    return { ok: false, message: "Meddelandet skickades, men bilden kunde inte sparas." };
  }
  revalidatePath(`/klubb/${clubId}/meddelanden`);
  return { ok: true, threadId };
}

/** Opening a conversation marks it read. */
export async function markRead(clubId: string, threadId: string): Promise<void> {
  if (!isUuid(clubId) || !isUuid(threadId)) return;
  const context = await loadClubContext(clubId);
  if (!context) return;
  await context.supabase
    .from("message_thread_members")
    .update({ last_read_at: new Date().toISOString() })
    .eq("thread_id", threadId)
    .eq("user_id", context.userId);
}

/** When the member's newest conversation in the club last got a message: the open conversation's quiet check every 20 s. */
export async function latestMessageAt(clubId: string): Promise<string | null> {
  if (!isUuid(clubId)) return null;
  const context = await loadClubContext(clubId);
  if (!context) return null;
  // Row-level security: only conversations the member is in.
  const { data } = await context.supabase
    .from("message_threads")
    .select("last_message_at")
    .eq("club_id", clubId)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.last_message_at as string | undefined) ?? null;
}

/** Klar, or open again: the one asked or the one asking (the database checks). */
export async function setRequestDone(clubId: string, requestId: string, done: boolean): Promise<{ ok: boolean }> {
  if (!isUuid(clubId) || !isUuid(requestId)) return { ok: false };
  const context = await loadClubContext(clubId);
  if (!context) return { ok: false };
  const { error } = await context.supabase.rpc("set_message_request_done", { p_id: requestId, p_done: done });
  revalidatePath(`/klubb/${clubId}`, "layout");
  return { ok: !error };
}

export type ReachWarning = { name: string; items: string[]; /** The attachments they can't open. */ keys: string[] };

/**
 * Before sending (TJ, 2026-12-29): who among the recipients can't open what is
 * sent along. The text reaches them anyway; the attachment shows greyed.
 */
export async function checkReach(clubId: string, recipients: unknown, attached: unknown): Promise<ReachWarning[]> {
  const parsed = z.object({ recipients: z.array(z.string().uuid()).max(50), attached: z.array(z.string().max(120)).max(10) }).safeParse({ recipients, attached });
  if (!isUuid(clubId) || !parsed.success || !parsed.data.attached.length || !parsed.data.recipients.length) return [];
  const context = await loadClubContext(clubId);
  if (!context) return [];
  const refs = parsed.data.attached.flatMap((k) => {
    const ref = parseAttachmentKey(k);
    return ref ? [ref] : [];
  });
  const kinds = [...new Set(refs.map((r) => r.type))];
  const keyOf = (r: (typeof refs)[number]) => `${r.type}:${r.id}${r.sub ? `/${r.sub}` : ""}`;
  const others = parsed.data.recipients.filter((id) => id !== context.userId);
  const [reach, { data: profiles }] = await Promise.all([
    loadPeopleReach(context, others),
    context.supabase.from("profiles").select("id, full_name").in("id", others),
  ]);
  const name = new Map((profiles ?? []).map((p) => [p.id as string, ((p.full_name as string | null) ?? "").trim()]));
  return others.flatMap((id) => {
    const r = reach.get(id);
    if (!r) return [];
    const items = kinds.filter((k) => !canOpenAttachment(k, r)).map((k) => ATTACHMENT_KIND_LABEL[k]);
    const keys = refs.filter((ref) => !canOpenAttachment(ref.type, r)).map(keyOf);
    return items.length ? [{ name: name.get(id) || "Ledare utan namn", items, keys }] : [];
  });
}
