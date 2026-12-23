import { Suspense } from "react";
import { loadBoardAccess } from "@/lib/board/data";
import { t } from "@/lib/i18n";
import { SectionTabs } from "../section-tabs";

// Styrelse: the board's meetings, decisions, year wheel and finances. Each
// page checks who may read it; the tabs only hide Ekonomi from readers.
export default function BoardLayout({ children, params }: LayoutProps<"/klubb/[clubId]/styrelse">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-4 px-4 py-4">
      <Suspense fallback={null}>
        <Tabs params={params} />
      </Suspense>
      {children}
    </main>
  );
}

async function Tabs({ params }: Pick<LayoutProps<"/klubb/[clubId]/styrelse">, "params">) {
  const { clubId } = await params;
  const access = await loadBoardAccess(clubId);
  if (!access.read) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <h1 className="text-xl font-semibold">{t("board.title", "Styrelse")}</h1>
      <SectionTabs
        section="styrelse"
        label={t("board.tabs", "Styrelsens delar")}
        tabs={[
          { path: "", label: t("board.tab.meetings", "Möten") },
          { path: "beslut", label: t("board.tab.decisions", "Beslut") },
          { path: "arshjul", label: t("board.tab.year", "Årshjul") },
          ...(access.board ? [{ path: "ekonomi", label: t("board.tab.finance", "Ekonomi") }] : []),
        ]}
      />
    </div>
  );
}
