import { APP_FULL_NAME, APP_NAME } from "@/lib/config";

/**
 * The product name as a simple wordmark in the app's own type: "Regia" in
 * Archivo, heavy and slightly condensed like the key numbers. With `full`,
 * the full name follows in small muted text from tablet width up, where
 * there is room for it.
 */
export function Wordmark({ full = false }: { full?: boolean }) {
  return (
    <span className="inline-flex items-baseline gap-2.5">
      <span className="wordmark">{APP_NAME}</span>
      {full && (
        <span className="hidden text-xs font-medium tracking-wide text-muted sm:inline">{APP_FULL_NAME}</span>
      )}
    </span>
  );
}
