import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoLine, InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { OPPONENTS_DENIED, requireOpponentScouting } from "@/lib/opponent-scouting/context";
import { loadReports } from "@/lib/opponent-scouting/data";
import { buttonPrimary, card } from "../../spelide/ui";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Motståndare – ${APP_NAME}` };

export default function OpponentsPage({ params }: PageProps<"/klubb/[clubId]/matcher/motstandare">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Opponents params={params} />
    </Suspense>
  );
}

async function Opponents({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/motstandare">, "params">) {
  const { clubId } = await params;
  return <OpponentsKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function OpponentsKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireOpponentScouting(clubId);
  if (!context) notFound();

  const header = (
    <div>
      <div className="flex items-center gap-2">
        <EditableText as="h1" className="text-2xl font-semibold" {...te("opponents.title", "Motståndare")} />
        <InfoTip label={t("common.aboutPage", "Om sidan")}>
          <EditableText
            as="p"
            {...te(
              "opponents.intro",
              "Scouta kommande motståndare direkt från läktaren. Starta klockan vid avspark och tryck på färdiga knappar, så får varje notering rätt matchminut. Efteråt blir det en kort rapport som tränarna kan läsa.",
            )}
          />
          <p className="mt-2">
            {t("opponents.privacy", "Spelare noteras med tröjnummer, inte namn. Rapporterna tas bort automatiskt 12 månader efter matchen.")}
          </p>
        </InfoTip>
      </div>
    </div>
  );
  if (context === "denied") {
    return (
      <>
        {header}
        <p className={card}>{t("opponents.denied", OPPONENTS_DENIED)}</p>
      </>
    );
  }

  const reports = await loadReports(context.supabase, context.team.id);
  const base = `/klubb/${clubId}/matcher/motstandare`;

  return (
    <>
      {header}
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`${base}/ny`} className={`${buttonPrimary} min-h-12 text-lg`}>
          {t("opponents.start", "Starta livrapport")}
        </Link>
        <Link href={`${base}/knappar`} className="inline-flex min-h-11 items-center font-medium text-primary-ink underline">
          {t("opponents.ownButtons", "Era egna knappar")}
        </Link>
      </div>

      {reports.length === 0 ? (
        <InfoLine
          className={`${card} text-muted`}
          text={t("opponents.empty.short", "Inga rapporter än.")}
          info={t("opponents.empty.info", "Starta en livrapport när du ser en kommande motståndare spela.")}
        />
      ) : (
        <section aria-labelledby="opponent-reports" className={card}>
          <h2 id="opponent-reports" className="mb-2 text-lg font-semibold">
            {t("opponents.list", "Rapporter")}
          </h2>
          <ul className="divide-y divide-border">
            {reports.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {r.opponent}
                    {r.against && <span className="font-normal text-muted"> mot {r.against}</span>}
                  </p>
                  <p className="text-sm text-muted">
                    {r.playedOn} · {r.taps} {r.taps === 1 ? "notering" : "noteringar"}
                  </p>
                </div>
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold">
                  {r.status === "live" ? t("opponents.status.live", "Pågår") : t("opponents.status.done", "Klar")}
                </span>
                {r.status === "live" && (
                  <Link
                    href={`${base}/${r.id}/live`}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 font-medium hover:bg-surface-muted"
                  >
                    {t("opponents.continue", "Fortsätt live")}
                  </Link>
                )}
                <Link
                  href={`${base}/${r.id}`}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 font-medium hover:bg-surface-muted"
                >
                  {t("opponents.open", "Läs rapporten")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
