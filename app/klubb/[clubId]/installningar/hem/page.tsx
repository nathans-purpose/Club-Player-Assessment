import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { catalogFor, twoSize } from "@/lib/home/custom";
import { loadHomeChoice } from "@/lib/home/custom-data";
import type { HomeSlot } from "@/lib/home/summary";
import { t } from "@/lib/i18n";
import { loadClubNav } from "@/lib/navigation/data";
import { MENU_LABELS } from "@/lib/navigation/menu";
import { cardKey, NEEDS_TEAM, renderHomeCards } from "../../hem/home-cards";
import { HomeEditor } from "./home-editor";

export const metadata: Metadata = { title: `Anpassa Hem – ${APP_NAME}` };

// Anpassa Hem (TJ, 2026-12-26): every member, whatever their role, may
// arrange their own Hem from the cards of the pages they see. It lives under
// Inställningar so Hem itself stays clean; the role's Hem is the default.
export default function CustomizeHomePage({ params, searchParams }: PageProps<"/klubb/[clubId]/installningar/hem">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <CustomizeHome params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CustomizeHome({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/installningar/hem">, "params" | "searchParams">) {
  const { clubId } = await params;
  const { roll } = await searchParams;
  const context = await requireClubMember(clubId);
  const nav = await loadClubNav(clubId);
  const choice = await loadHomeChoice(context.supabase, clubId, nav, [typeof roll === "string" ? roll : undefined]);
  const catalog = catalogFor(choice.menu).filter((entry) => context.team || !NEEDS_TEAM.has(entry.card));
  const current = choice.own ?? choice.standard;

  // Every card the member may add, drawn with its real data in both sizes,
  // and the sizes the role's own Hem uses (a card can stand there that lies here).
  const wanted = new Map<string, HomeSlot>();
  for (const slot of [
    ...catalog.flatMap((entry): HomeSlot[] => [
      { card: entry.card, size: "small" },
      { card: entry.card, size: twoSize(entry.card) },
    ]),
    ...choice.standard,
    ...current,
  ]) {
    wanted.set(cardKey(slot), slot);
  }
  const rendered = await renderHomeCards({ clubId, context, nav, slots: [...wanted.values()] });
  const cards: Record<string, ReactNode> = Object.fromEntries(rendered);

  return (
    <HomeEditor
      clubId={clubId}
      area={choice.area}
      roleName={choice.role?.name ?? nav?.roleName ?? null}
      roles={(nav?.homeRoles ?? []).map(({ area, name }) => ({ area, name }))}
      initial={current}
      standard={choice.standard}
      catalog={catalog.map((entry) => ({ ...entry, groupLabel: MENU_LABELS[entry.group] }))}
      cards={cards}
    />
  );
}
