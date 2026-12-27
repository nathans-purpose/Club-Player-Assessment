import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { Stepper } from "../../stepper";
import { LeadersManager } from "./leaders-manager";

export const metadata: Metadata = { title: `Bjud in ledarna – ${APP_NAME}` };

// Kom igång 7: invite leaders by email or with a shareable link.
export default function LeadersStepPage({ params }: PageProps<"/kom-igang/[clubId]/ledare">) {
  return (
    <>
      <Stepper current={7} />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <LeadersStep params={params} />
      </Suspense>
    </>
  );
}

async function LeadersStep({ params }: Pick<PageProps<"/kom-igang/[clubId]/ledare">, "params">) {
  const { clubId } = await params;
  return <LeadersManager clubId={clubId} />;
}
