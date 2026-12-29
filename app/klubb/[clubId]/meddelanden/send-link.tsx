import Link from "next/link";

/**
 * "Skicka": opens a new message with this match, assessment or opponent
 * report already attached (TJ, 2026-12-29), like the button on a training
 * plan or the tactics board.
 */
export function SendInMessage({ clubId, attach, label = "Skicka" }: { clubId: string; attach: string; label?: string }) {
  return (
    <Link
      href={`/klubb/${clubId}/meddelanden?ny=1&bifoga=${encodeURIComponent(attach)}`}
      scroll={false}
      aria-label={`${label} i ett meddelande`}
      title={`${label} i ett meddelande`}
      data-testid="send-in-message"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink lg:min-h-9"
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 3L10 14M21 3l-7 18-4-7-7-4z" />
      </svg>
      <span>{label}</span>
    </Link>
  );
}
