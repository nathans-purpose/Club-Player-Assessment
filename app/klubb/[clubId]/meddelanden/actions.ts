"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isUuid, loadClubContext } from "@/lib/assessment/data";
import { loadMentionPages, loadMentionPlayers } from "@/lib/messages/data";
import { loadAttachables } from "@/lib/messages/attachments";
import { attachmentToken, encodeBody } from "@/lib/messages/tokens";
import { loadClubNav } from "@/lib/navigation/data";

// Meddelanden (TJ, 2026-12-28): start a conversation, write in one, mark it read.
// The database lets only the conversation's people read or write it.

export type MessageResult = { ok: true; threadId: string } | { ok: false; message: string };

const FAILED = { ok: false, message: "Det gick inte att skicka. Försök igen." } as const;

const picked = z.array(z.object({ shown: z.string().min(2).max(90), token: z.string().min(5).max(220) })).max(50);
const text = z.string().trim().max(3000);
const attachments = z.array(z.string().max(120)).max(10).default([]);

/** The text as it is stored: picked names and written-out ones become links the writer may give. */
async function encode(clubId: string, body: string, picks: z.infer<typeof picked>, attached: string[]) {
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
  const attachables = attached.length ? await loadAttachables(context, [...(nav?.menu.main ?? []), ...(nav?.menu.more ?? [])]) : [];
  const files = attached.flatMap((key) => {
    const a = attachables.find((x) => x.key === key);
    return a ? [attachmentToken(a)] : [];
  });
  const written = encodeBody(body, safe, players, pages).trim();
  const full = [written, ...new Set(files)].filter(Boolean).join("\n");
  return full ? { context, body: full } : null;
}

export async function startThread(clubId: string, input: unknown): Promise<MessageResult> {
  const parsed = z
    .object({
      recipients: z.array(z.string().uuid()).min(1).max(50),
      subject: z.string().trim().max(80),
      body: text,
      picked,
      attachments,
    })
    .safeParse(input);
  if (!isUuid(clubId) || !parsed.success) return { ok: false, message: "Välj minst en mottagare." };
  const encoded = await encode(clubId, parsed.data.body, parsed.data.picked, parsed.data.attachments);
  if (!encoded) return { ok: false, message: "Skriv något eller bifoga något först." };
  const { data, error } = await encoded.context.supabase.rpc("start_message_thread", {
    p_club_id: clubId,
    p_recipients: parsed.data.recipients,
    p_subject: parsed.data.subject,
    p_body: encoded.body.slice(0, 4000),
  });
  if (error || typeof data !== "string") return FAILED;
  revalidatePath(`/klubb/${clubId}/meddelanden`);
  return { ok: true, threadId: data };
}

export async function sendMessage(clubId: string, threadId: string, input: unknown): Promise<MessageResult> {
  const parsed = z.object({ body: text, picked, attachments }).safeParse(input);
  if (!isUuid(clubId) || !isUuid(threadId) || !parsed.success) return { ok: false, message: "Skriv något först." };
  const encoded = await encode(clubId, parsed.data.body, parsed.data.picked, parsed.data.attachments);
  if (!encoded) return { ok: false, message: "Skriv något eller bifoga något först." };
  const { error } = await encoded.context.supabase
    .from("messages")
    .insert({ thread_id: threadId, author_id: encoded.context.userId, body: encoded.body.slice(0, 4000) });
  if (error) return FAILED;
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
