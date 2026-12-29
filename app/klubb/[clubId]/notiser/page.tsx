import type { Metadata } from "next";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadClubNav } from "@/lib/navigation/data";
import { dismissNotices, restoreNotices } from "./actions";
import { NoticeList } from "./notice-list";

export const metadata: Metadata = { title: `Notiser – ${APP_NAME}` };

// What needs doing or is worth knowing now, for the member's role. Nothing is
// stored: a notice goes away by itself once the thing is done.
export default function NoticesPage({ params }: PageProps<"/klubb/[clubId]/notiser">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Notices params={params} />
      </Suspense>
    </main>
  );
}

async function Notices({ params }: Pick<PageProps<"/klubb/[clubId]/notiser">, "params">) {
  const { clubId } = await params;
  return <NoticesView clubId={clubId} />;
}

/** The notices, as a page or as the layer over a page from the top bar. */
export async function NoticesView({ clubId }: { clubId: string }) {
  await requireClubMember(clubId);
  const nav = await loadClubNav(clubId);
  const notices = nav?.notices ?? [];
  const cleared = nav?.clearedNotices ?? 0;
  const smallButton =
    "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink";
  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-bold" {...te("notices.title", "Notiser")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "notices.intro",
                "Det som väntar på dig och det som är bra att veta just nu. En notis försvinner av sig själv när saken är gjord. Har du läst en notis kan du ta bort den med krysset, eller rensa alla. Den kommer tillbaka om något nytt händer.",
              )}
            />
          </InfoTip>
        </div>
      </div>
      {notices.length > 0 ? (
        <NoticeList
          clubId={clubId}
          notices={notices}
          todoLabel={t("notices.todo", "Att göra")}
          infoLabel={t("notices.info", "Bra att veta")}
          removeLabel={t("notices.remove", "Ta bort")}
        />
      ) : (
        <EditableText
          as="p"
          className="card p-4"
          {...te("notices.empty", "Inget väntar på dig just nu.")}
        />
      )}
      {notices.length > 1 || cleared > 0 ? (
        <div className="-mt-2 flex flex-wrap items-center justify-end gap-2">
          {cleared > 0 ? (
            <form action={restoreNotices.bind(null, clubId)}>
              <button type="submit" className={smallButton} data-testid="notices-restore">
                {t("notices.restore", "Visa rensade")} ({cleared})
              </button>
            </form>
          ) : null}
          {notices.length > 1 ? (
            <form action={dismissNotices.bind(null, clubId, null)}>
              <button type="submit" className={smallButton} data-testid="notices-clear">
                {t("notices.clear", "Rensa alla")}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
