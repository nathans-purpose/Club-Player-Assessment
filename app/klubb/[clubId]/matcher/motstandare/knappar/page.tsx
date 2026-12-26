import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { InfoTip } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { OPPONENTS_DENIED, requireOpponentScouting } from "@/lib/opponent-scouting/context";
import { loadOwnButtons } from "@/lib/opponent-scouting/data";
import { PLAYER_BUTTONS, TEAM_BUTTONS } from "@/lib/opponent-scouting/model";
import { card } from "../../../spelide/ui";
import { OwnButtonsForm } from "./own-buttons-form";

export const metadata: Metadata = { title: `Egna knappar – ${APP_NAME}` };

export default function OwnButtonsPage({ params }: PageProps<"/klubb/[clubId]/matcher/motstandare/knappar">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <OwnButtons params={params} />
    </Suspense>
  );
}

async function OwnButtons({ params }: Pick<PageProps<"/klubb/[clubId]/matcher/motstandare/knappar">, "params">) {
  const { clubId } = await params;
  const context = await requireOpponentScouting(clubId);
  if (!context) notFound();
  if (context === "denied") return <p className={card}>{t("opponents.denied", OPPONENTS_DENIED)}</p>;
  const own = await loadOwnButtons(context.supabase, context.team.id);

  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/matcher/motstandare`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary-ink underline">
          {t("opponents.back", "Alla motståndarrapporter")}
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">{t("opponents.buttons.title", "Era egna knappar")}</h1>
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            {t(
              "opponents.buttons.intro",
              "Lägg till det ni ofta vill notera och som inte redan finns. Era knappar visas efter de färdiga i livrapporten, för alla i klubben som scoutar.",
            )}
          </InfoTip>
        </div>
      </div>
      <OwnButtonsForm clubId={clubId} own={own.map((b) => ({ id: b.id, kind: b.kind, label: b.label }))} />
      <section aria-labelledby="builtin" className={card}>
        <h2 id="builtin" className="text-lg font-semibold">
          {t("opponents.buttons.builtin", "Färdiga knappar")}
        </h2>
        <p className="mt-2 text-sm font-semibold">{t("opponents.buttons.team", "Om laget")}</p>
        <p className="text-sm text-muted">{TEAM_BUTTONS.map((b) => b.label).join(" · ")}</p>
        <p className="mt-2 text-sm font-semibold">{t("opponents.buttons.player", "Om en spelare")}</p>
        <p className="text-sm text-muted">{PLAYER_BUTTONS.map((b) => b.label).join(" · ")}</p>
      </section>
    </>
  );
}
