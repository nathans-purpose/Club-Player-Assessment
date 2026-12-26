import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadStaff, myWritableParts } from "@/lib/playing-idea/data";
import { StartMethods } from "./start-methods";

export const metadata: Metadata = { title: `Kom igång med identiteten – ${APP_NAME}` };

export default function StartPage({ params }: PageProps<"/klubb/[clubId]/spelide/kom-igang">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Start params={params} />
    </Suspense>
  );
}

async function Start({ params }: Pick<PageProps<"/klubb/[clubId]/spelide/kom-igang">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  if (!context.team) notFound();
  const staff = await loadStaff(context);
  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/spelide`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("idea.back", "← Identitet")}
        </Link>
        <h1 className="text-2xl font-bold">{t("idea.start.heading", "Börja med er identitet")}</h1>
        <p className="mt-2 max-w-prose text-muted">
          {t(
            "idea.start.lead",
            "När appen vet vilket lag ni vill ha kan den visa vad som är viktigt på varje position, och bedömningen av spelarna blir mer träffsäker. Välj hur ni vill göra det. Ni kan byta när som helst.",
          )}
        </p>
      </div>
      <StartMethods clubId={clubId} writesGame={myWritableParts(context, staff).includes("game")} />
    </>
  );
}
