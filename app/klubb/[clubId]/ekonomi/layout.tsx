import { t } from "@/lib/i18n";

// Ekonomi: the board's budget against what has come in and gone out. Its own
// item in the menu (TJ, 2026-12-24), no longer a tab under Styrelse. The page
// checks that the reader sits on the board.
export default function FinanceLayout({ children }: LayoutProps<"/klubb/[clubId]/ekonomi">) {
  return (
    <main className="finance-page mx-auto flex w-full flex-col gap-4 px-4 py-4">
      <h1 className="text-xl font-semibold">{t("board.tab.finance", "Ekonomi")}</h1>
      {children}
    </main>
  );
}
