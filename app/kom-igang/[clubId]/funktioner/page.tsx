import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FeaturePicker } from "@/components/feature-picker";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { requireAdminClub } from "@/lib/onboarding/club";
import { featurePickerCopy } from "@/lib/settings/feature-picker-copy";
import { parseFeatures } from "@/lib/settings/features";
import { createClient } from "@/lib/supabase/server";
import { Stepper } from "../../stepper";

export const metadata: Metadata = { title: `Välj funktioner – ${APP_NAME}` };

// Kom igång 3: right after the club is created, the admin picks which parts
// of the app the club uses, with a picture of Hem that follows the ticks.
// Nothing has to be settled now: "Bestäm senare" keeps every part on, and the
// choice can be changed any time under Inställningar › Funktioner.
export default function FeaturesStepPage({ params, searchParams }: PageProps<"/kom-igang/[clubId]/funktioner">) {
  return (
    <>
      <Stepper current={3} />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <FeaturesStep params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function FeaturesStep({ params, searchParams }: PageProps<"/kom-igang/[clubId]/funktioner">) {
  const { clubId } = await params;
  const { klubbmarke } = await searchParams;
  await requireAdminClub(clubId);
  const supabase = await createClient();
  const { data: club } = await supabase.from("clubs").select("features").eq("id", clubId).maybeSingle();
  const next = `/kom-igang/${clubId}/sasong${klubbmarke === "fel" ? "?klubbmarke=fel" : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">{t("onboarding.features.title", "Vad vill ni använda?")}</h1>
        <p className="mt-2 max-w-prose text-muted">
          {t(
            "onboarding.features.intro",
            "Välj de delar som passar er klubb. Har ni ingen scout kan ni ta bort Scouting, har ni ingen fystränare Träning och fys. Ni kan lägga till eller ta bort delar när som helst under Inställningar.",
          )}
        </p>
      </div>
      <FeaturePicker
        clubId={clubId}
        initial={parseFeatures(club?.features as unknown[] | null)}
        next={next}
        copy={{ ...featurePickerCopy(), save: t("onboarding.features.save", "Spara och fortsätt") }}
        secondary={
          <Link href={next} className="inline-flex min-h-11 items-center px-2 font-semibold underline">
            {t("onboarding.features.later", "Bestäm senare →")}
          </Link>
        }
      />
    </div>
  );
}
