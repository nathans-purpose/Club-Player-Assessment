import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { loadAccount, loadPost, requireMarketing } from "@/lib/marketing/data";
import { localDate, localTime } from "@/lib/marketing/model";
import { Composer, type Draft } from "./composer";
import { clubInitials } from "./ui";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

type Props = PageProps<"/klubb/[clubId]/marknadsforing">;

// Nytt inlägg: a post made on the computer and seen in a phone before it goes
// out. ?id= opens a draft or a planned post to change it.
export default function NewPostPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <NewPost params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function NewPost({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <NewPostKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function NewPostKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const context = await requireMarketing(clubId);
  const { supabase, club } = context;
  const id = typeof query.id === "string" ? query.id : "";
  const [account, post] = await Promise.all([loadAccount(supabase, clubId), id ? loadPost(supabase, clubId, id) : null]);
  const draft: Draft | null =
    post && post.status !== "published"
      ? {
          id: post.id,
          kind: post.kind,
          caption: post.caption,
          location: post.location,
          tagged: post.tagged,
          altText: post.altText,
          media: post.media,
          date: post.scheduledAt ? localDate(new Date(post.scheduledAt)) : null,
          time: post.scheduledAt ? localTime(new Date(post.scheduledAt)) : null,
          status: post.status,
        }
      : null;

  return (
    <section className="card flex min-h-0 flex-1 flex-col gap-3 p-4 @4xl:p-5">
      {query.sparat === "1" && draft && (
        <p role="status" className="text-sm font-medium text-primary-ink">
          {t("marketing.savedDraft", "Sparat som utkast. Det finns under Planerat.")}
        </p>
      )}
      {draft?.status === "failed" && (
        <p role="alert" className="text-sm font-medium text-danger">
          {post?.error ?? t("marketing.failed", "Inlägget kunde inte publiceras. Försök igen.")}
        </p>
      )}
      <Composer
        key={draft?.id ?? "new"}
        clubId={clubId}
        handle={account?.handle ?? "klubbens_konto"}
        avatar={club.crestUrl}
        initials={clubInitials(club.shortName ?? club.name)}
        test={account?.mode !== "live"}
        hasAccount={Boolean(account)}
        draft={draft}
      />
    </section>
  );
}
