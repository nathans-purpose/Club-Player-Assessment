import type { Metadata } from "next";
import { Suspense } from "react";
import { StartMethods } from "@/app/klubb/[clubId]/spelide/kom-igang/start-methods";
import { loadClubContext } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { requireAdminClub } from "@/lib/onboarding/club";
import { loadStaff, myWritableParts } from "@/lib/playing-idea/data";
import { Stepper } from "../../stepper";

export const metadata: Metadata = { title: `Identitet – ${APP_NAME}` };

// Kom igång 5: the playing idea comes first, before the players, so the
// assessment knows what the club is looking for. It can be skipped.
export default function PlayingIdeaStepPage({ params, searchParams }: PageProps<"/kom-igang/[clubId]/spelide">) {
  return (
    <>
      <Stepper current={5} />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <PlayingIdeaStep params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PlayingIdeaStep({ params, searchParams }: PageProps<"/kom-igang/[clubId]/spelide">) {
  const { clubId } = await params;
  const { klubbmarke } = await searchParams;
  await requireAdminClub(clubId);
  const context = await loadClubContext(clubId);
  const staff = context ? await loadStaff(context) : null;
  const next = `/kom-igang/${clubId}/spelare${klubbmarke === "fel" ? "?klubbmarke=fel" : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("onboarding.idea.title", "Börja med er identitet")}</h1>
        <p className="mt-2 max-w-prose text-muted">
          {t(
            "onboarding.idea.intro",
            "Det första ni gör. Beskriv vilket lag ni vill ha, så vet appen vad som är viktigt på varje position när spelarna bedöms. Välj hur ni vill göra det. Sportchef och styrelse fyller i sina delar när de har bjudits in.",
          )}
        </p>
      </div>
      <StartMethods clubId={clubId} writesGame={Boolean(context && staff && myWritableParts(context, staff).includes("game"))} onboardingNext={next} />
    </div>
  );
}
