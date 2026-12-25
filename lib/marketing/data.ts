import "server-only";
import { notFound } from "next/navigation";
import { isUuid, loadClubContext, requireClubMember, type ClubContext } from "@/lib/assessment/data";
import { isMenuItemOff } from "@/lib/settings/features";
import { connectionFor, type PostStats } from "./connection";
import { isPostKind, MEDIA_BUCKET, parseMedia, type Media, type Platform, type PostKind, type PostStatus } from "./model";

type Supabase = ClubContext["supabase"];

export type Account = { handle: string; mode: "test" | "live" } | null;

export type Post = {
  id: string;
  kind: PostKind;
  caption: string;
  location: string | null;
  tagged: string[];
  altText: string | null;
  media: (Media & { url: string | null })[];
  status: PostStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  test: boolean;
  error: string | null;
  createdAt: string;
  stats: PostStats | null;
  statsAt: string | null;
};

export type Comment = {
  id: string;
  postId: string;
  author: string;
  body: string;
  commentedAt: string;
  hidden: boolean;
  reply: string | null;
  repliedAt: string | null;
  test: boolean;
};

/** Whether the signed-in member may work with the club's marketing (the database's can_manage_marketing()). */
export async function canMarket(supabase: Supabase, clubId: string): Promise<boolean> {
  const { data } = await supabase.rpc("can_manage_marketing", { p_club_id: clubId });
  return data === true;
}

/** For the pages: members who may work with marketing, in a club that uses it. Others get a 404. */
export async function requireMarketing(clubId: string): Promise<ClubContext> {
  const context = await requireClubMember(clubId);
  if (isMenuItemOff("marketing", context.club.features) || !(await canMarket(context.supabase, clubId))) notFound();
  return context;
}

/** For server actions: the context, or null when the member may not. */
export async function marketingContext(clubId: string): Promise<ClubContext | null> {
  if (!isUuid(clubId)) return null;
  const context = await loadClubContext(clubId);
  if (!context || isMenuItemOff("marketing", context.club.features)) return null;
  return (await canMarket(context.supabase, clubId)) ? context : null;
}

export async function loadAccount(supabase: Supabase, clubId: string, platform: Platform = "instagram"): Promise<Account> {
  const { data } = await supabase
    .from("marketing_accounts")
    .select("handle, mode")
    .eq("club_id", clubId)
    .eq("platform", platform)
    .maybeSingle();
  return data ? { handle: data.handle as string, mode: data.mode === "live" ? "live" : "test" } : null;
}

const POST_SELECT =
  "id, kind, caption, location, tagged, alt_text, media, status, scheduled_at, published_at, test, error, created_at, external_id, stat_likes, stat_comments, stat_shares, stat_saves, stat_reach, stat_views, stats_at";

const num = (v: unknown) => (typeof v === "number" ? v : null);

/** Links to a post's files that live an hour, made in one call for all posts. */
async function withUrls(supabase: Supabase, clubId: string, rows: Record<string, unknown>[]): Promise<Post[]> {
  const parsed = rows.map((r) => ({ row: r, media: parseMedia(clubId, r.media) }));
  const paths = [...new Set(parsed.flatMap((p) => p.media.map((m) => m.path)))];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return parsed.map(({ row: r, media }) => ({
    id: r.id as string,
    kind: isPostKind(r.kind) ? r.kind : "image",
    caption: (r.caption as string) ?? "",
    location: (r.location as string | null) ?? null,
    tagged: (r.tagged as string[] | null) ?? [],
    altText: (r.alt_text as string | null) ?? null,
    media: media.map((m) => ({ ...m, url: urls.get(m.path) ?? null })),
    status: r.status as PostStatus,
    scheduledAt: (r.scheduled_at as string | null) ?? null,
    publishedAt: (r.published_at as string | null) ?? null,
    test: Boolean(r.test),
    error: (r.error as string | null) ?? null,
    createdAt: r.created_at as string,
    stats: r.stats_at
      ? {
          likes: num(r.stat_likes),
          comments: num(r.stat_comments),
          shares: num(r.stat_shares),
          saves: num(r.stat_saves),
          reach: num(r.stat_reach),
          views: num(r.stat_views),
        }
      : null,
    statsAt: (r.stats_at as string | null) ?? null,
  }));
}

export async function loadPost(supabase: Supabase, clubId: string, postId: string): Promise<Post | null> {
  if (!isUuid(postId)) return null;
  const { data } = await supabase.from("marketing_posts").select(POST_SELECT).eq("club_id", clubId).eq("id", postId).maybeSingle();
  return data ? (await withUrls(supabase, clubId, [data]))[0] : null;
}

/** Published posts, newest first. */
export async function loadPublished(supabase: Supabase, clubId: string, limit = 12): Promise<Post[]> {
  const { data } = await supabase
    .from("marketing_posts")
    .select(POST_SELECT)
    .eq("club_id", clubId)
    .eq("platform", "instagram")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(limit);
  return withUrls(supabase, clubId, data ?? []);
}

/** Every post that touches a period: published, planned or a draft made in it. */
export async function loadPostsBetween(supabase: Supabase, clubId: string, from: Date, to: Date): Promise<Post[]> {
  const f = from.toISOString();
  const t = to.toISOString();
  const { data } = await supabase
    .from("marketing_posts")
    .select(POST_SELECT)
    .eq("club_id", clubId)
    .eq("platform", "instagram")
    .or(
      `and(published_at.gte.${f},published_at.lt.${t}),and(published_at.is.null,scheduled_at.gte.${f},scheduled_at.lt.${t}),and(status.eq.draft,scheduled_at.is.null,created_at.gte.${f},created_at.lt.${t})`,
    )
    .order("created_at");
  return withUrls(supabase, clubId, data ?? []);
}

export async function loadComments(supabase: Supabase, clubId: string, postId: string): Promise<Comment[]> {
  const { data } = await supabase
    .from("marketing_comments")
    .select("id, post_id, author, body, commented_at, hidden, reply, replied_at, test")
    .eq("club_id", clubId)
    .eq("post_id", postId)
    .order("commented_at", { ascending: false });
  return (data ?? []).map((c) => ({
    id: c.id as string,
    postId: c.post_id as string,
    author: c.author as string,
    body: c.body as string,
    commentedAt: c.commented_at as string,
    hidden: Boolean(c.hidden),
    reply: (c.reply as string | null) ?? null,
    repliedAt: (c.replied_at as string | null) ?? null,
    test: Boolean(c.test),
  }));
}

/** Comments without a reply, per post: the count beside each post in Kommentarer. */
export async function loadUnanswered(supabase: Supabase, clubId: string): Promise<Map<string, number>> {
  const { data } = await supabase
    .from("marketing_comments")
    .select("post_id")
    .eq("club_id", clubId)
    .is("reply", null)
    .eq("hidden", false);
  const counts = new Map<string, number>();
  for (const r of data ?? []) counts.set(r.post_id as string, (counts.get(r.post_id as string) ?? 0) + 1);
  return counts;
}

/**
 * Sends one post through the club's link and marks it published, or failed
 * with the reason. In test mode nothing leaves Regia, and the post gets the
 * test link's example comments so Kommentarer can be tried.
 */
export async function publishPost(supabase: Supabase, clubId: string, post: Post, account: NonNullable<Account>): Promise<{ ok: boolean }> {
  const link = connectionFor("instagram", account.mode);
  try {
    const { externalId } = await link.publish({
      kind: post.kind,
      caption: post.caption,
      location: post.location,
      tagged: post.tagged,
      altText: post.altText,
      media: post.media.map((m) => ({ type: m.type, url: m.url ?? "" })),
    });
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("marketing_posts")
      .update({ status: "published", published_at: now, external_id: externalId, test: link.test, error: null })
      .eq("id", post.id)
      .eq("club_id", clubId);
    if (error) return { ok: false };
    const incoming = await link.comments(externalId, null);
    if (incoming.length) {
      await supabase.from("marketing_comments").insert(
        incoming.map((c) => ({
          club_id: clubId,
          post_id: post.id,
          author: c.author,
          body: c.body,
          commented_at: c.commentedAt.toISOString(),
          external_id: c.externalId,
          test: link.test,
        })),
      );
    }
    return { ok: true };
  } catch {
    await supabase
      .from("marketing_posts")
      .update({ status: "failed", error: "Instagram tog inte emot inlägget. Försök igen." })
      .eq("id", post.id)
      .eq("club_id", clubId);
    return { ok: false };
  }
}

/**
 * Publishes planned posts whose time has come. Until Regia has a job that runs
 * on its own, this runs when someone opens Marknadsföring, so in test mode a
 * planned post turns published the next time the page is opened after its time.
 */
export async function publishDue(supabase: Supabase, clubId: string): Promise<void> {
  const account = await loadAccount(supabase, clubId);
  if (!account) return;
  const { data } = await supabase
    .from("marketing_posts")
    .select(POST_SELECT)
    .eq("club_id", clubId)
    .eq("status", "scheduled")
    .lte("scheduled_at", new Date().toISOString())
    .limit(10);
  if (!data?.length) return;
  for (const post of await withUrls(supabase, clubId, data)) await publishPost(supabase, clubId, post, account);
}

/** Published posts since a moment, newest first, for Statistik. */
export async function loadPublishedSince(supabase: Supabase, clubId: string, since: Date): Promise<Post[]> {
  const { data } = await supabase
    .from("marketing_posts")
    .select(POST_SELECT)
    .eq("club_id", clubId)
    .eq("platform", "instagram")
    .eq("status", "published")
    .gte("published_at", since.toISOString())
    .order("published_at", { ascending: false })
    .limit(100);
  return withUrls(supabase, clubId, data ?? []);
}

/** How long fetched numbers are kept before they are asked for again. */
const STATS_FRESH_MS = 30 * 60000;

/**
 * Fetches new numbers for the published posts of the last 90 days whose
 * numbers are older than half an hour. Runs when Statistik is opened.
 */
export async function refreshStats(supabase: Supabase, clubId: string): Promise<void> {
  const account = await loadAccount(supabase, clubId);
  if (!account) return;
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const stale = new Date(Date.now() - STATS_FRESH_MS).toISOString();
  const { data } = await supabase
    .from("marketing_posts")
    .select("id, kind, external_id, published_at, test")
    .eq("club_id", clubId)
    .eq("status", "published")
    .gte("published_at", since)
    .not("external_id", "is", null)
    .or(`stats_at.is.null,stats_at.lt.${stale}`)
    .limit(50);
  for (const p of data ?? []) {
    const link = connectionFor("instagram", p.test ? "test" : account.mode);
    try {
      const s = await link.stats(p.external_id as string, isPostKind(p.kind) ? p.kind : "image", new Date(p.published_at as string));
      await supabase
        .from("marketing_posts")
        .update({
          stat_likes: s.likes,
          stat_comments: s.comments,
          stat_shares: s.shares,
          stat_saves: s.saves,
          stat_reach: s.reach,
          stat_views: s.views,
          stats_at: new Date().toISOString(),
        })
        .eq("id", p.id as string)
        .eq("club_id", clubId);
    } catch {
      // The old numbers stay; the next visit tries again.
    }
  }
}
