import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { LeadersManager } from "../../../../kom-igang/[clubId]/ledare/leaders-manager";

export const metadata: Metadata = { title: `Bjud in ledare – ${APP_NAME}` };

// Inställningar › Bjud in ledare (admins only): the same invites as Kom igång
// step 7, without the steps, so an admin can invite people at any time.
export default function SettingsLeadersPage({ params }: PageProps<"/klubb/[clubId]/installningar/ledare">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Leaders params={params} />
    </Suspense>
  );
}

async function Leaders({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/ledare">, "params">) {
  const { clubId } = await params;
  return <LeadersManager clubId={clubId} inSettings />;
}
