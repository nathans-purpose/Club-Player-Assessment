"use server";

import { refresh } from "next/cache";
import { isUuid } from "@/lib/assessment/data";
import { connectionFor } from "@/lib/marketing/connection";
import { loadAccount, loadPost, marketingContext, publishPost } from "@/lib/marketing/data";
import {
  captionProblem,
  cleanHandle,
  fromLocal,
  isPostKind,
  MEDIA_BUCKET,
  mediaProblem,
  parseMedia,
  parseTags,
} from "@/lib/marketing/model";

// Marknadsföring's actions. The database lets only admins, the board and the
// Marknadsansvarig write (20270121000000_marketing.sql). Publishing goes
// through the club's link (lib/marketing/connection.ts): in test mode nothing
// leaves Regia.

export type Result = { ok: true; id?: string; message?: string } | { ok: false; message: string };

const NOT_ALLOWED = "Bara klubbens admin, styrelsen och marknadsansvarig kan göra det här.";
const FAILED = "Det gick inte att spara. Försök igen.";

/** The club's Instagram account name. In test mode only the name, shown in the preview. */
export async function saveAccount(clubId: string, form: FormData): Promise<Result> {
  const context = await marketingContext(clubId);
  if (!context) return { ok: false, message: NOT_ALLOWED };
  const handle = cleanHandle(String(form.get("handle") ?? ""));
  if (!handle) return { ok: false, message: "Skriv kontots namn, till exempel solnafc. Bara bokstäver, siffror, punkt och understreck." };
  const { error } = await context.supabase
    .from("marketing_accounts")
    .upsert({ club_id: clubId, platform: "instagram", handle, mode: "test" }, { onConflict: "club_id,platform" });
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

export type PostIntent = "draft" | "schedule" | "publish";

/**
 * Saves a post from Nytt inlägg: as a draft, planned for a time, or published
 * now. The files have already gone from the browser to the club's folder;
 * their paths come along in order.
 */
export async function savePost(clubId: string, intent: PostIntent, form: FormData): Promise<Result> {
  const context = await marketingContext(clubId);
  if (!context) return { ok: false, message: NOT_ALLOWED };
  const { supabase } = context;

  const kind = form.get("kind");
  if (!isPostKind(kind)) return { ok: false, message: "Välj vilken sorts inlägg det är." };
  let rawMedia: unknown = [];
  try {
    rawMedia = JSON.parse(String(form.get("media") ?? "[]"));
  } catch {}
  const media = parseMedia(clubId, rawMedia);
  const caption = String(form.get("caption") ?? "").replace(/\r\n/g, "\n");
  const location = String(form.get("location") ?? "").trim().slice(0, 100) || null;
  const tagged = parseTags(String(form.get("tagged") ?? ""));
  const altText = String(form.get("alt_text") ?? "").trim().slice(0, 1000) || null;

  const captionIssue = captionProblem(caption);
  if (captionIssue) return { ok: false, message: captionIssue };
  if (intent !== "draft") {
    const issue = mediaProblem(kind, media);
    if (issue) return { ok: false, message: issue };
  }

  let scheduledAt: string | null = null;
  if (intent === "schedule") {
    const at = fromLocal(String(form.get("date") ?? ""), String(form.get("time") ?? ""));
    if (!at) return { ok: false, message: "Välj dag och tid för när inlägget ska publiceras." };
    if (at.getTime() < Date.now() - 60000) return { ok: false, message: "Välj en tid som inte har passerat." };
    scheduledAt = at.toISOString();
  }

  const account = await loadAccount(supabase, clubId);
  if (intent !== "draft" && !account) return { ok: false, message: "Skriv först klubbens Instagram-konto högst upp." };

  const row = {
    club_id: clubId,
    platform: "instagram",
    kind,
    caption,
    location,
    tagged,
    alt_text: kind === "reel" || kind === "story" ? null : altText,
    media,
    status: intent === "schedule" ? "scheduled" : "draft",
    scheduled_at: scheduledAt,
    error: null,
  };

  // An existing draft or planned post is changed in place; a published one never.
  const id = String(form.get("id") ?? "");
  let postId: string;
  let previous: string[] = [];
  if (isUuid(id)) {
    const { data: old } = await supabase
      .from("marketing_posts")
      .select("media, status")
      .eq("id", id)
      .eq("club_id", clubId)
      .maybeSingle();
    if (!old || old.status === "published") return { ok: false, message: "Inlägget är redan publicerat och kan inte ändras här." };
    previous = parseMedia(clubId, old.media).map((m) => m.path);
    const { error } = await supabase.from("marketing_posts").update(row).eq("id", id).eq("club_id", clubId);
    if (error) return { ok: false, message: FAILED };
    postId = id;
  } else {
    const { data, error } = await supabase.from("marketing_posts").insert(row).select("id").single();
    if (error || !data) return { ok: false, message: FAILED };
    postId = data.id as string;
  }
  // Files taken out of the post are removed from the club's folder.
  const kept = new Set(media.map((m) => m.path));
  const dropped = previous.filter((p) => !kept.has(p));
  if (dropped.length) await supabase.storage.from(MEDIA_BUCKET).remove(dropped);

  if (intent === "publish" && account) {
    const post = await loadPost(supabase, clubId, postId);
    if (!post) return { ok: false, message: FAILED };
    const result = await publishPost(supabase, clubId, post, account);
    refresh();
    if (!result.ok) return { ok: false, message: "Inlägget sparades men kunde inte publiceras. Försök igen från Planerat." };
    return { ok: true, id: postId };
  }
  refresh();
  return { ok: true, id: postId };
}

/** Removes a draft or a planned post, with its files. A published post stays on Instagram; here it is only removed from the list. */
export async function deletePost(clubId: string, postId: string): Promise<Result> {
  const context = await marketingContext(clubId);
  if (!context || !isUuid(postId)) return { ok: false, message: NOT_ALLOWED };
  const { supabase } = context;
  const { data } = await supabase.from("marketing_posts").select("media").eq("id", postId).eq("club_id", clubId).maybeSingle();
  if (!data) return { ok: false, message: "Inlägget finns inte längre." };
  const { error } = await supabase.from("marketing_posts").delete().eq("id", postId).eq("club_id", clubId);
  if (error) return { ok: false, message: FAILED };
  const paths = parseMedia(clubId, data.media).map((m) => m.path);
  if (paths.length) await supabase.storage.from(MEDIA_BUCKET).remove(paths);
  refresh();
  return { ok: true };
}

/** The club's reply to a comment. */
export async function replyToComment(clubId: string, commentId: string, form: FormData): Promise<Result> {
  const context = await marketingContext(clubId);
  if (!context || !isUuid(commentId)) return { ok: false, message: NOT_ALLOWED };
  const { supabase, userId } = context;
  const text = String(form.get("reply") ?? "").trim();
  if (!text) return { ok: false, message: "Skriv ett svar." };
  if (text.length > 2200) return { ok: false, message: "Svaret får vara högst 2 200 tecken." };
  const { data: comment } = await supabase
    .from("marketing_comments")
    .select("external_id, test")
    .eq("id", commentId)
    .eq("club_id", clubId)
    .maybeSingle();
  if (!comment) return { ok: false, message: "Kommentaren finns inte längre." };
  const account = await loadAccount(supabase, clubId);
  try {
    await connectionFor("instagram", comment.test || !account ? "test" : account.mode).reply((comment.external_id as string | null) ?? null, text);
  } catch {
    return { ok: false, message: "Instagram tog inte emot svaret. Försök igen." };
  }
  const { error } = await supabase
    .from("marketing_comments")
    .update({ reply: text, replied_at: new Date().toISOString(), replied_by: userId })
    .eq("id", commentId)
    .eq("club_id", clubId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}

/** Hides a comment from others on Instagram, or shows it again. */
export async function setCommentHidden(clubId: string, commentId: string, hidden: boolean): Promise<Result> {
  const context = await marketingContext(clubId);
  if (!context || !isUuid(commentId)) return { ok: false, message: NOT_ALLOWED };
  const { supabase } = context;
  const { data: comment } = await supabase
    .from("marketing_comments")
    .select("external_id, test")
    .eq("id", commentId)
    .eq("club_id", clubId)
    .maybeSingle();
  if (!comment) return { ok: false, message: "Kommentaren finns inte längre." };
  const account = await loadAccount(supabase, clubId);
  try {
    await connectionFor("instagram", comment.test || !account ? "test" : account.mode).setHidden((comment.external_id as string | null) ?? null, hidden);
  } catch {
    return { ok: false, message: "Instagram tog inte emot ändringen. Försök igen." };
  }
  const { error } = await supabase.from("marketing_comments").update({ hidden }).eq("id", commentId).eq("club_id", clubId);
  if (error) return { ok: false, message: FAILED };
  refresh();
  return { ok: true };
}
