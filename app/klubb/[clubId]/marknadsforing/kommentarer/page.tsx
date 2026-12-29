import Link from "next/link";
import { Suspense } from "react";
import { InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { loadAccount, loadComments, loadPublished, loadUnanswered, requireMarketing } from "@/lib/marketing/data";
import { whenLabel } from "@/lib/marketing/model";
import { CommentRow } from "../comment-row";
import { PhonePreview } from "../phone-preview";
import { clubInitials } from "../ui";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

type Props = PageProps<"/klubb/[clubId]/marknadsforing/kommentarer">;

// Kommentarer: the latest published posts on the left, the comments on the
// chosen one in the middle with a reply field each, and the post in the phone.
export default function CommentsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Comments params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function firstLine(text: string): string {
  const line = text.split("\n")[0].replace(/#[\p{L}\p{N}_]+/gu, "").trim() || "Utan text";
  return line.length > 40 ? `${line.slice(0, 38).trimEnd()} …` : line;
}

async function Comments({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <CommentsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function CommentsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { supabase, club } = await requireMarketing(clubId);
  const [account, posts, unanswered] = await Promise.all([
    loadAccount(supabase, clubId),
    loadPublished(supabase, clubId),
    loadUnanswered(supabase, clubId),
  ]);
  const chosen = posts.find((p) => p.id === query.inlagg) ?? posts[0] ?? null;
  const comments = chosen ? await loadComments(supabase, clubId, chosen.id) : [];
  const base = `/klubb/${clubId}/marknadsforing`;

  if (!chosen)
    return (
      <section className="card flex flex-col items-start gap-2 p-5">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold">{t("marketing.comments.none", "Inga publicerade inlägg än")}</h2>
          <InfoTip label={t("common.explain", "Förklaring")}>
            {t("marketing.comments.noneBody", "När ett inlägg är publicerat syns kommentarerna på det här, och du kan svara direkt från datorn.")}
          </InfoTip>
        </div>
        <Link href={base} className="font-semibold text-primary-ink underline-offset-2 hover:underline">
          {t("marketing.tab.new", "Nytt inlägg")}
        </Link>
      </section>
    );

  return (
    <section className="card grid min-h-0 flex-1 gap-5 p-4 @4xl:grid-cols-[240px_minmax(0,1fr)_300px] @4xl:p-5">
      <nav aria-label={t("marketing.comments.posts", "Senaste inläggen")} className="flex min-w-0 flex-col gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">{t("marketing.comments.posts", "Senaste inläggen")}</h2>
        <ul className="flex flex-col gap-2">
          {posts.map((p) => {
            const count = unanswered.get(p.id) ?? 0;
            const current = p.id === chosen.id;
            const thumb = p.media[0];
            return (
              <li key={p.id}>
                <Link
                  href={`${base}/kommentarer?inlagg=${p.id}`}
                  aria-current={current ? "page" : undefined}
                  className={`flex min-h-14 items-center gap-2.5 rounded-xl border p-2 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink ${
                    current ? "border-primary bg-[color-mix(in_srgb,var(--primary)_9%,var(--surface))]" : "border-border bg-surface hover:bg-surface-muted"
                  }`}
                >
                  <span className="size-11 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
                    {thumb?.url && thumb.type === "image/jpeg" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumb.url} alt="" className="size-full object-cover" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{firstLine(p.caption)}</span>
                    <span className="block text-xs text-muted">
                      {p.publishedAt ? whenLabel(new Date(p.publishedAt)) : ""}
                      {p.test ? " · test" : ""}
                    </span>
                  </span>
                  {count > 0 && (
                    <span className="rounded-full bg-primary px-2 text-xs font-semibold text-on-primary">
                      {count} {count === 1 ? "ny" : "nya"}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-2">
        {query.publicerat === "1" && (
          <p role="status" className="rounded-xl bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))] px-3 py-2 text-sm font-medium">
            {chosen.test
              ? t("marketing.publishedTest", "Publicerat i testläge. Inget har skickats till Instagram. Kommentarerna nedan är exempel att prova med.")
              : t("marketing.published", "Publicerat på Instagram.")}
          </p>
        )}
        <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
          {t("marketing.comments.on", "Kommentarer på \u201d{post}\u201d ({count})")
            .replace("{post}", firstLine(chosen.caption))
            .replace("{count}", String(comments.length))}
        </h2>
        {comments.length === 0 ? (
          <p className="text-sm text-muted">{t("marketing.comments.empty", "Inga kommentarer än.")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {comments.map((c) => (
              <CommentRow
                key={c.id}
                clubId={clubId}
                handle={account?.handle ?? "klubben"}
                comment={{ ...c, when: whenLabel(new Date(c.commentedAt)) }}
              />
            ))}
          </ul>
        )}
        <p className="mt-auto pt-2 text-xs text-muted">
          {chosen.test
            ? t("marketing.comments.testNote", "Testläge: kommentarerna är påhittade och svaren skickas inte till Instagram.")
            : t("marketing.comments.note", "Svaren syns på Instagram med klubbens namn. Dölj gör att andra inte ser kommentaren.")}
        </p>
      </div>

      <PhonePreview
        handle={account?.handle ?? "klubbens_konto"}
        avatar={club.crestUrl}
        initials={clubInitials(club.shortName ?? club.name)}
        kind={chosen.kind}
        media={chosen.media}
        caption={chosen.kind === "story" ? "" : chosen.caption}
        location={chosen.location}
        label={t("marketing.comments.phone", "Inlägget som kommentarerna hör till")}
      />
    </section>
  );
}
