"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// The person's side of Meddelanden från Regia: answer while the case is open,
// and mark it read. The database checks that it is their own conversation.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SupportReplyResult = { ok: true } | { ok: false; message: string; closed?: boolean };

export async function answerRegia(clubId: string, conversationId: string, body: string): Promise<SupportReplyResult> {
  const text = body.trim().slice(0, 4000);
  if (!UUID.test(clubId) || !UUID.test(conversationId) || !text) return { ok: false, message: "Skriv något först." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_support_message", { p_conversation_id: conversationId, p_body: text });
  if (error) {
    if (/closed/.test(error.message)) return { ok: false, closed: true, message: "Ärendet är stängt och kan inte besvaras längre." };
    if (/rate_limited/.test(error.message)) return { ok: false, message: "Du har skickat många meddelanden. Vänta en stund." };
    return { ok: false, message: "Det gick inte att skicka. Försök igen." };
  }
  revalidatePath(`/klubb/${clubId}/meddelanden`);
  return { ok: true };
}

export async function markRegiaRead(clubId: string, conversationId: string) {
  if (!UUID.test(clubId) || !UUID.test(conversationId)) return;
  const supabase = await createClient();
  await supabase.rpc("mark_support_conversation_read", { p_conversation_id: conversationId });
  // The number on Meddelanden in the top bar.
  revalidatePath(`/klubb/${clubId}`, "layout");
}
