import Link from "next/link";
import type { Notice } from "@/lib/navigation/notices";

/** Notices as rows with one action each; also used at the top of Hem. */
export function NoticeList({
  notices,
  todoLabel,
  infoLabel,
}: {
  notices: Notice[];
  todoLabel: string;
  infoLabel: string;
}) {
  return (
    <ul className="flex flex-col divide-y divide-border card-inset">
      {notices.map((n) => (
        <li key={n.key} className="flex items-center gap-x-3 gap-y-2 p-3 sm:gap-x-4 sm:p-4">
          {/* On a phone a red or grey dot says "Att göra" or "Bra att veta". */}
          <span
            className={`size-2 shrink-0 rounded-full sm:hidden ${n.kind === "todo" ? "bg-danger" : "bg-muted"}`}
            aria-hidden="true"
          />
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold max-sm:sr-only ${
              n.kind === "todo" ? "bg-danger/10 text-danger" : "bg-surface-muted text-muted"
            }`}
          >
            {n.kind === "todo" ? todoLabel : infoLabel}
          </span>
          <span className="min-w-0 flex-1 max-sm:text-sm max-sm:leading-snug">{n.text}</span>
          <Link
            href={n.href}
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-border px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink max-sm:max-w-[7.5rem] max-sm:border-0 max-sm:px-0 max-sm:text-right max-sm:text-[13px] max-sm:leading-tight max-sm:text-primary-ink"
          >
            {n.action}
            <span className="sm:hidden" aria-hidden="true">&nbsp;›</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
