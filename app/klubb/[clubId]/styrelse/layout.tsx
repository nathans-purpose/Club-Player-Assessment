import Link from "next/link";
import { Suspense } from "react";
import { loadBoardAccess, loadBoardYear } from "@/lib/board/data";
import { boardYearLabel } from "@/lib/board/year";
import { t } from "@/lib/i18n";
import { SectionTabs } from "../section-tabs";
import { YearPicker } from "./year-picker";
import { keepPage } from "@/lib/navigation/keep-page";

// Styrelse: the board's meetings, decisions and year wheel. Each page checks
// who may read it. Ekonomi is a menu item of its own (../ekonomi). The board
// has its own year (lib/board/year.ts); an earlier one can be opened here.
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
  return <TabsKept clubId={clubId} />;
}

// Kept in the browser like the board's pages (lib/navigation/keep-page.ts).
async function TabsKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const access = await loadBoardAccess(clubId);
  if (!access.read) return null;
  const year = await loadBoardYear(clubId);
  const label = (y: number) => boardYearLabel(y, year.startMonth);
  return (
    <>
      {year.past && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[color-mix(in_srgb,var(--scale-mid)_50%,var(--surface))] bg-[color-mix(in_srgb,var(--scale-mid)_20%,var(--surface))] px-4 py-2 text-sm"
        >
          <span>
            {t("board.yearPast", "Du tittar på {year}, ett avslutat år. Protokoll kan fortfarande skrivas klart.").replace("{year}", label(year.viewed))}
          </span>
          <YearPicker clubId={clubId} years={[]} viewed={year.viewed} current={year.current} labels={{}} backLabel={t("board.yearBack", "Till {year}").replace("{year}", label(year.current))} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="text-xl font-semibold">
          {t("board.title", "Styrelse")}
          {year.past && <span className="num ml-2 text-muted">{label(year.viewed)}</span>}
        </h1>
        <SectionTabs
          section="styrelse"
          label={t("board.tabs", "Styrelsens delar")}
          tabs={[
            { path: "", label: t("board.tab.meetings", "Möten") },
            { path: "beslut", label: t("board.tab.decisions", "Beslut") },
            { path: "arshjul", label: t("board.tab.year", "Årshjul") },
            { path: "aret", label: t("board.tab.summary", "Året i korthet") },
          ]}
        />
        <div className="ml-auto flex items-center gap-3">
          {access.board && !year.past && !year.reviewed && (
            <Link href={`/klubb/${clubId}/styrelse/nytt-ar`} className="text-sm font-semibold text-primary-ink hover:underline">
              {t("board.yearReview", "Gå igenom {year}").replace("{year}", label(year.current))}
            </Link>
          )}
          {year.years.length > 1 && (
            <YearPicker
              clubId={clubId}
              years={year.years}
              viewed={year.viewed}
              current={year.current}
              labels={Object.fromEntries(year.years.map((y) => [y, label(y)]))}
            />
          )}
        </div>
      </div>
    </>
  );
}
