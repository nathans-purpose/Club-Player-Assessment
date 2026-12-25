import "server-only";
import type { Media, Platform, PostKind } from "./model";
import { type PostStats, testStats } from "./stats";

export type { PostStats };

// The link between Regia and a service such as Instagram. The pages and the
// database talk only to this interface, so the test link below can be
// replaced by the real one (Instagram API with Instagram Login) without
// changing them. See docs/instagram-koppling.md for what the real link needs.

export type OutgoingPost = {
  kind: PostKind;
  caption: string;
  location: string | null;
  tagged: string[];
  altText: string | null;
  /** Links the service can fetch the files from, in order. */
  media: (Pick<Media, "type"> & { url: string })[];
};

export type IncomingComment = { externalId: string; author: string; body: string; commentedAt: Date };

export interface SocialConnection {
  /** True when nothing leaves Regia: the page says so wherever it could publish. */
  readonly test: boolean;
  publish(post: OutgoingPost): Promise<{ externalId: string }>;
  /** New comments on a published post since it was last asked. */
  comments(externalId: string, since: Date | null): Promise<IncomingComment[]>;
  reply(commentExternalId: string | null, text: string): Promise<void>;
  setHidden(commentExternalId: string | null, hidden: boolean): Promise<void>;
  /** The post's numbers now (Instagram's media insights). */
  stats(externalId: string, kind: PostKind, publishedAt: Date): Promise<PostStats>;
}

/** Example comments, so Kommentarer can be tried in test mode. Clearly made up. */
const SAMPLE_COMMENTS: Omit<IncomingComment, "externalId" | "commentedAt">[] = [
  { author: "testkonto.anna", body: "Vi kommer! Hela familjen 💚" },
  { author: "testkonto.mikke", body: "Vilken tid öppnar kiosken?" },
  { author: "testkonto.sara", body: "Lycka till grabbar!" },
];

/**
 * Test mode: publishing only gives the post a made-up id, and a published post
 * gets three example comments a few minutes later. Nothing is sent anywhere.
 */
export const testConnection: SocialConnection = {
  test: true,
  async publish() {
    return { externalId: `test_${crypto.randomUUID()}` };
  },
  async comments(externalId, since) {
    if (since) return [];
    const now = Date.now();
    return SAMPLE_COMMENTS.map((c, i) => ({
      ...c,
      externalId: `${externalId}_c${i}`,
      commentedAt: new Date(now - (SAMPLE_COMMENTS.length - i) * 4 * 60000),
    }));
  },
  async reply() {},
  async setHidden() {},
  async stats(externalId, kind, publishedAt) {
    return testStats(externalId, kind, publishedAt);
  },
};

/**
 * The link for a club's account. Only the test link exists so far; an account
 * in live mode will get the real one once it is built.
 */
export function connectionFor(_platform: Platform, mode: "test" | "live"): SocialConnection {
  if (mode === "live") throw new Error("The real link to the service is not built yet.");
  return testConnection;
}
