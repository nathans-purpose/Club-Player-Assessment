import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { FeaturePicker } from "@/components/feature-picker";
import { requireClubAdmin } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { featurePickerCopy } from "@/lib/settings/feature-picker-copy";

export const metadata: Metadata = { title: `Funktioner – ${APP_NAME}` };

// Inställningar › Funktioner: the same choice as in Kom igång, any time later.
export default function FeaturesSettingsPage({ params }: PageProps<"/klubb/[clubId]/installningar/funktioner">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <FeaturesSettings params={params} />
    </Suspense>
  );
}

async function FeaturesSettings({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/funktioner">, "params">) {
  const { clubId } = await params;
  const { club, team } = await requireClubAdmin(clubId);
  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/installningar`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("settings.back", "← Inställningar")}
        </Link>
        <p className="text-sm text-muted">{[club.name, team?.name].filter(Boolean).join(" · ")}</p>
        <EditableText as="h1" className="mt-1 text-2xl font-bold" {...te("features.title", "Funktioner")} />
        <EditableText
          as="p"
          className="mt-2 max-w-prose text-muted"
          {...te(
            "features.intro",
            "Välj vilka delar av appen klubben använder. En del ni tar bort försvinner ur menyn och Hem för alla, men det som redan är sparat finns kvar och kommer tillbaka om ni lägger till delen igen.",
          )}
        />
      </div>
      <FeaturePicker clubId={clubId} initial={club.features} copy={featurePickerCopy()} />
    </>
  );
}
