"use client";

import { usePathname } from "next/navigation";
import { t } from "@/lib/i18n";
import { viewBoardYear } from "./actions";

/**
 * The board's years: the current one and the earlier ones, which open for
 * reading. With only backLabel, a button back to the current year.
 */
export function YearPicker({
  clubId,
  years,
  viewed,
  current,
  labels,
  backLabel,
}: {
  clubId: string;
  years: number[];
  viewed: number;
  current: number;
  labels: Record<number, string>;
  backLabel?: string;
}) {
  const path = usePathname();
  if (backLabel) {
    return (
      <form action={viewBoardYear.bind(null, clubId, null, path)} className="ml-auto">
        <button className="min-h-9 font-semibold underline underline-offset-2 hover:no-underline">{backLabel}</button>
      </form>
    );
  }
  return (
    <details className="relative">
      <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
        <span className="sr-only">{t("board.yearPicker", "Styrelsens år")}:</span>
        <span className="num font-semibold">{labels[viewed] ?? viewed}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3 text-muted" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-border bg-surface p-2 shadow-lg">
        <p className="px-3 pt-1 pb-2 text-xs text-muted">{t("board.yearPickerTitle", "Styrelsens verksamhetsår")}</p>
        {years.map((y) => (
          <form key={y} action={viewBoardYear.bind(null, clubId, y === current ? null : y, path)}>
            <button
              aria-current={y === viewed ? "true" : undefined}
              className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 text-left text-sm ${y === viewed ? "bg-tile font-semibold" : "hover:bg-surface-muted"}`}
            >
              <span className="num">{labels[y] ?? y}</span>
              <span className="text-xs text-muted">
                {y === current ? t("board.yearOngoing", "Pågår") : t("board.yearClosed", "Avslutat, går att läsa")}
              </span>
            </button>
          </form>
        ))}
        <p className="border-t border-border px-3 pt-2 pb-1 text-xs text-muted">{t("board.yearPickerNote", "Lagets säsong väljs för sig, i laget.")}</p>
      </div>
    </details>
  );
}
