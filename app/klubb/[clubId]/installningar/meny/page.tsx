import type { Metadata } from "next";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadClubNav } from "@/lib/navigation/data";
import { arrangeMenu, standardSections } from "@/lib/navigation/layout";
import { MENU_LABELS, type MenuItem, TOP_BAR_ITEMS } from "@/lib/navigation/menu";
import { MenuEditor } from "./menu-editor";

export const metadata: Metadata = { title: `Anpassa menyn – ${APP_NAME}` };

// Anpassa menyn (TJ, 2026-12-26): every member may order the side menu and
// sort it under headings of their own, or have everything together. Lives
// under Inställningar beside Anpassa Hem; the standard menu is the start.
export default function CustomizeMenuPage({ params }: PageProps<"/klubb/[clubId]/installningar/meny">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <CustomizeMenu params={params} />
    </Suspense>
  );
}

async function CustomizeMenu({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/meny">, "params">) {
  const { clubId } = await params;
  await requireClubMember(clubId);
  const nav = await loadClubNav(clubId);
  // Notiser and Meddelanden are icons in the top bar (TJ, 2026-12-28), not in the menu.
  const items = (nav?.menu.main ?? []).filter((i) => !TOP_BAR_ITEMS.includes(i));
  const clubName = t("nav.clubGroup", "Klubben");
  const labels = Object.fromEntries(items.map((i) => [i, t(`nav.menu.${i}`, MENU_LABELS[i])])) as Record<MenuItem, string>;
  return (
    <MenuEditor
      clubId={clubId}
      labels={labels}
      initial={arrangeMenu(items, nav?.menuLayout ?? null, clubName, true)}
      standard={standardSections(items, clubName).filter((s) => s.items.length > 0)}
      initialHidden={nav?.menuHidden ?? []}
      moreCount={nav?.menu.more.length ?? 0}
    />
  );
}
