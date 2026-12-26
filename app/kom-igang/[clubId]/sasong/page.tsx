import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SeasonCalendarForm } from "@/components/season-calendar-form";
import { loadClubContext } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { requireAdminClub } from "@/lib/onboarding/club";
import { suggestedSeasonLabel } from "@/lib/season/calendar";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { Stepper } from "../../stepper";

export const metadata: Metadata = { title: `Säsongen – ${APP_NAME}` };

// Kom igång 4: how the season looks. When preseason, a cup and the league
// start (a month is enough), which days the team trains, and how early the
// squad is confirmed. All of it can wait: "Fyll i senare" moves on, and it
// can be changed any time under Inställningar › Säsong och träning.
export default function SeasonStepPage({ params, searchParams }: PageProps<"/kom-igang/[clubId]/sasong">) {
  return (
    <>
      <Stepper current={4} />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <SeasonStep params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SeasonStep({ params, searchParams }: PageProps<"/kom-igang/[clubId]/sasong">) {
  const { clubId } = await params;
  const { klubbmarke } = await searchParams;
  await requireAdminClub(clubId);
  const context = await loadClubContext(clubId);
  const today = new Date().toISOString().slice(0, 10);
  const calendar = context ? await loadSeasonCalendar(context.supabase, context.activeSeason?.id) : null;
  const next = `/kom-igang/${clubId}/spelide${klubbmarke === "fel" ? "?klubbmarke=fel" : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{t("onboarding.season.title", "Hur ser säsongen ut?")}</h1>
        <p className="mt-1 max-w-prose text-muted">
          {t(
            "onboarding.season.intro",
            "En månad räcker, dagen fyller ni i när ni vet den. Det ger en helhetsbild av året och påminner i tid om att fastställa truppen.",
          )}
        </p>
      </div>
      {calendar ? (
        <SeasonCalendarForm
          clubId={clubId}
          // A club created late in the year usually plans next year's season.
          calendar={calendar.dates.length ? calendar : { ...calendar, label: suggestedSeasonLabel(today) }}
          today={today}
          next={next}
          saveLabel={t("onboarding.season.save", "Spara och fortsätt")}
          secondary={
            <Link href={next} className="inline-flex min-h-11 items-center px-2 font-semibold underline">
              {t("onboarding.season.later", "Fyll i senare →")}
            </Link>
          }
        />
      ) : (
        <Link href={next} className="inline-flex min-h-11 items-center font-semibold underline">
          {t("onboarding.season.later", "Fyll i senare →")}
        </Link>
      )}
    </div>
  );
}
