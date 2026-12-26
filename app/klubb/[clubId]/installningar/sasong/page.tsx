import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { SeasonCalendarForm } from "@/components/season-calendar-form";
import { requireClubAdmin } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { InfoLine } from "@/components/info-tip";
import { t, te } from "@/lib/i18n";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { SeasonFormatForm } from "./season-format-form";

export const metadata: Metadata = { title: `Säsong och träning – ${APP_NAME}` };

// Inställningar › Säsong och träning: the same as Kom igång's season step, any time later.
export default function SeasonSettingsPage({ params }: PageProps<"/klubb/[clubId]/installningar/sasong">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <SeasonSettings params={params} />
    </Suspense>
  );
}

async function SeasonSettings({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/sasong">, "params">) {
  const { clubId } = await params;
  const context = await requireClubAdmin(clubId);
  const calendar = await loadSeasonCalendar(context.supabase, context.activeSeason?.id);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/installningar`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("settings.back", "← Inställningar")}
        </Link>
        <p className="text-sm text-muted">{[context.club.name, context.team?.name].filter(Boolean).join(" · ")}</p>
        <EditableText as="h1" className="mt-1 text-2xl font-bold" {...te("settings.season", "Säsong och träning")} />
      </div>
      {context.activeSeason && (
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <InfoLine
            className="flex-1 text-sm"
            text={t("chapter.settings.now", "Säsong {label} pågår.").replace("{label}", context.activeSeason.label)}
            info={t(
              "chapter.settings.about",
              "När den är slut startar ni nästa som ett nytt kapitel. Gör ingen det, startar appen den själv när den nya säsongen börjar.",
            )}
          />
          <Link
            href={`/klubb/${clubId}/ny-sasong`}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 font-semibold text-primary-ink hover:bg-surface-muted"
          >
            {t("chapter.settings.start", "Starta nästa säsong")} ›
          </Link>
        </div>
      )}
      <SeasonFormatForm
        clubId={clubId}
        format={context.club.seasonFormat}
        startMonth={context.club.seasonStartMonth}
        endsOn={context.activeSeason?.endsOn ?? `${new Date().getFullYear()}-12-31`}
      />
      {calendar ? (
        <SeasonCalendarForm clubId={clubId} calendar={calendar} today={today} />
      ) : (
        <p className="text-muted">{t("settings.season.none", "Laget har ingen aktiv säsong.")}</p>
      )}
    </>
  );
}
