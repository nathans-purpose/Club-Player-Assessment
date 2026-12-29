import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadSquad, requireStaffTab } from "@/lib/staff-tabs/data";
import { TruppTabs } from "../trupp-tabs";
import { DetailsEditor } from "./details-editor";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Ålder och kontrakt – ${APP_NAME}` };

// Trupp › Ålder och kontrakt (it used to sit under Träning). Every member of
// a club with a team can read it, as before; who may write is decided by
// staffAccess().writeDetails, and contracts only show when the club turns them on.
export default function DetailsPage({ params }: PageProps<"/klubb/[clubId]/alder">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-6 px-4 py-6">
      <TruppTabs />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Details params={params} />
      </Suspense>
    </main>
  );
}

async function Details({ params }: Pick<PageProps<"/klubb/[clubId]/alder">, "params">) {
  const { clubId } = await params;
  return <DetailsKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function DetailsKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-semibold" {...te("fitness.details.title", "Ålder och kontrakt")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "fitness.details.intro",
                "Bara födelseåret sparas, inte hela datumet. Det räcker för åldern i Träning och för planeringen av kommande säsonger. Kontrakt används bara om klubben slår på det.",
              )}
            />
          </InfoTip>
        </div>
      </div>
      <DetailsEditor
        clubId={clubId}
        isAdmin={context.role === "admin"}
        readOnly={!context.access.writeDetails}
        trackContracts={context.trackContracts}
        players={squad.map((p) => ({ id: p.id, name: p.fullName, birthYear: p.birthYear, contractUntil: p.contractUntil }))}
      />
    </>
  );
}
