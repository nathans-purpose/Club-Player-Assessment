import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { AvailabilityContent } from "../../fys/tillganglighet/page";
import { TruppTabs } from "../../trupp-tabs";

export const metadata: Metadata = { title: `Tillgänglighet – ${APP_NAME}` };

// Trupp › Tillgänglighet (TJ, 2026-12-27): the same page as Träning ›
// Tillgänglighet, so there is one place for availability with two ways in.
// It replaces Trupp › Frånvaro; the sporting director, who has no Träning
// menu, reaches it here.
export default function SquadAvailabilityPage({
  params,
}: PageProps<"/klubb/[clubId]/trupp/tillganglighet">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-6 px-4 py-6">
      <TruppTabs />
      <Suspense
        fallback={
          <p className="loading-note text-muted">
            {t("common.loading", "Laddar …")}
          </p>
        }
      >
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({
  params,
}: Pick<PageProps<"/klubb/[clubId]/trupp/tillganglighet">, "params">) {
  const { clubId } = await params;
  return <AvailabilityContent clubId={clubId} />;
}
