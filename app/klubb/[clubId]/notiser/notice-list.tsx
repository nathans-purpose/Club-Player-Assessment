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
    <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface">
      {notices.map((n) => (
        <li key={n.key} className="flex flex-col items-start gap-x-4 gap-y-2 p-4 sm:flex-row sm:items-center">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              n.kind === "todo" ? "bg-danger/10 text-danger" : "bg-surface-muted text-muted"
            }`}
          >
            {n.kind === "todo" ? todoLabel : infoLabel}
          </span>
          <span className="min-w-0 flex-1">{n.text}</span>
          <Link
            href={n.href}
            className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
          >
            {n.action}
          </Link>
        </li>
      ))}
    </ul>
  );
}
