import Link from "next/link";
import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { loadAccount, loadPost, loadPostsBetween, requireMarketing, type Post } from "@/lib/marketing/data";
import { addDays, dayLabel, fromLocal, localDate, localTime, POST_KIND_COPY, weekNumber, weekStart } from "@/lib/marketing/model";
import { DeletePost } from "../delete-post";
import { PhonePreview } from "../phone-preview";
import { clubInitials } from "../ui";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

type Props = PageProps<"/klubb/[clubId]/marknadsforing/planerat">;

// Planerat: a week of the club's posts, published, planned and drafts, Monday
// to Sunday. A post opens in the phone beside the week.
export default function PlannedPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Planned params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const STYLE: Record<Post["status"], string> = {
  published: "border-l-[var(--border)] bg-surface-muted text-muted",
  scheduled: "border-l-primary bg-[color-mix(in_srgb,var(--primary)_9%,var(--surface))]",
  draft: "border-l-[var(--scale-mid)] bg-[color-mix(in_srgb,var(--scale-mid)_14%,var(--surface))]",
  failed: "border-l-[var(--scale-low)] bg-[color-mix(in_srgb,var(--scale-low)_12%,var(--surface))]",
};

function moment(p: Post): Date {
  return new Date(p.publishedAt ?? p.scheduledAt ?? p.createdAt);
}

function statusLabel(p: Post): string {
  const at = localTime(moment(p));
  if (p.status === "published") return `${p.test ? "Publicerat (test)" : "Publicerat"} ${at}`;
  if (p.status === "scheduled") return `Planerat ${at}`;
  if (p.status === "failed") return "Misslyckades";
  return "Utkast";
}

function title(p: Post): string {
  const text = p.caption.split("\n")[0].replace(/#[\p{L}\p{N}_]+/gu, "").trim() || "Utan text";
  const label = POST_KIND_COPY[p.kind].label;
  return p.kind === "image" || text.toLowerCase().startsWith(label.toLowerCase()) ? text : `${label}: ${text}`;
}

async function Planned({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <PlannedKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function PlannedKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { supabase, club } = await requireMarketing(clubId);
  const today = localDate(new Date());
  const offset = Math.max(-52, Math.min(52, Number.parseInt(String(query.vecka ?? "0"), 10) || 0));
  const monday = weekStart(today, offset);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const from = fromLocal(monday, "00:00") ?? new Date(`${monday}T00:00:00Z`);
  const to = fromLocal(addDays(monday, 7), "00:00") ?? new Date(`${addDays(monday, 7)}T00:00:00Z`);
  const [account, posts] = await Promise.all([loadAccount(supabase, clubId), loadPostsBetween(supabase, clubId, from, to)]);
  const wanted = typeof query.planerat === "string" ? query.planerat : null;
  const chosen =
    (wanted && (posts.find((p) => p.id === wanted) ?? (await loadPost(supabase, clubId, wanted)))) ||
    posts.filter((p) => p.status === "scheduled").sort((a, b) => moment(a).getTime() - moment(b).getTime())[0] ||
    posts[posts.length - 1] ||
    null;
  const base = `/klubb/${clubId}/marknadsforing`;
  const weekHref = (o: number) => `${base}/planerat${o ? `?vecka=${o}` : ""}`;
  const pick = (id: string) => `${base}/planerat?${offset ? `vecka=${offset}&` : ""}planerat=${id}`;

  return (
    <section className="card grid min-h-0 flex-1 gap-5 p-4 @4xl:grid-cols-[minmax(0,1fr)_300px] @4xl:p-5">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-xs font-semibold tracking-wide text-muted uppercase">
            {t("marketing.week", "Vecka {n}").replace("{n}", String(weekNumber(monday)))}
          </h2>
          <Link href={weekHref(offset - 1)} className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted">
            ‹ {t("marketing.prevWeek", "Förra")}
          </Link>
          {offset !== 0 && (
            <Link href={weekHref(0)} className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted">
              {t("marketing.thisWeek", "Denna vecka")}
            </Link>
          )}
          <Link href={weekHref(offset + 1)} className="inline-flex min-h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted">
            {t("marketing.nextWeek", "Nästa")} ›
          </Link>
          <Link href={base} className="inline-flex min-h-9 items-center rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary hover:opacity-90">
            + {t("marketing.tab.new", "Nytt inlägg")}
          </Link>
        </div>
        <ol className="grid flex-1 auto-rows-fr gap-2 @2xl:grid-cols-7 @2xl:auto-rows-auto">
          {days.map((day) => {
            const own = posts.filter((p) => localDate(moment(p)) === day).sort((a, b) => moment(a).getTime() - moment(b).getTime());
            return (
              <li
                key={day}
                className={`flex min-h-24 flex-col gap-1.5 rounded-xl border bg-surface p-2 @2xl:min-h-72 ${day === today ? "border-primary" : "border-border"}`}
              >
                <h3 className="text-xs font-semibold text-muted">{dayLabel(day)}</h3>
                {own.map((p) => (
                  <Link
                    key={p.id}
                    href={pick(p.id)}
                    aria-current={chosen?.id === p.id ? "true" : undefined}
                    className={`rounded-lg border-l-[3px] px-2 py-1.5 text-xs leading-snug focus-visible:outline-2 focus-visible:outline-primary-ink ${STYLE[p.status]} ${
                      chosen?.id === p.id ? "ring-2 ring-primary" : "hover:brightness-95"
                    }`}
                  >
                    <b className="block text-[11px]">{statusLabel(p)}</b>
                    <span className="line-clamp-3 [overflow-wrap:anywhere]">{title(p)}</span>
                  </Link>
                ))}
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-muted">
          {t(
            "marketing.plannedNote",
            "Ett planerat inlägg publiceras när någon öppnar Marknadsföring efter den tiden. Med den riktiga kopplingen publicerar Regia själv på minuten.",
          )}
        </p>
      </div>

      <div className="flex flex-col items-center gap-3">
        {chosen ? (
          <>
            <PhonePreview
              handle={account?.handle ?? "klubbens_konto"}
              avatar={club.crestUrl}
              initials={clubInitials(club.shortName ?? club.name)}
              kind={chosen.kind}
              media={chosen.media}
              caption={chosen.kind === "story" ? "" : chosen.caption}
              location={chosen.location}
              compact
              label={`${POST_KIND_COPY[chosen.kind].label} · ${statusLabel(chosen).toLowerCase()}${
                chosen.status === "scheduled" ? ` ${dayLabel(localDate(moment(chosen))).toLowerCase()}` : ""
              }`}
            />
            <div className="flex flex-wrap justify-center gap-2">
              {chosen.status === "published" ? (
                <Link href={`${base}/kommentarer?inlagg=${chosen.id}`} className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted">
                  {t("marketing.tab.comments", "Kommentarer")}
                </Link>
              ) : (
                <Link href={`${base}?id=${chosen.id}`} className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted">
                  {t("marketing.edit", "Ändra")}
                </Link>
              )}
              <DeletePost clubId={clubId} postId={chosen.id} published={chosen.status === "published"} />
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">{t("marketing.weekEmpty", "Inga inlägg den här veckan.")}</p>
        )}
      </div>
    </section>
  );
}
