import Link from "next/link";
import { t } from "@/lib/i18n";
import type { Staff } from "@/lib/playing-idea/data";
import { PART_WRITERS, type Part } from "@/lib/playing-idea/staff";

/**
 * Who fills in the page's part. The role comes from the account, never picked
 * here: "Du fyller i som Huvudtränare", "Du fyller i som admin" while nobody in
 * the club has the role, or "Styrelsen fyller i den här delen" for a reader.
 */
export function RoleBanner({
  staff,
  clubId,
  isAdmin,
  part,
  canWrite,
  owner,
}: {
  staff: Staff;
  clubId: string;
  isAdmin: boolean;
  part: Part;
  canWrite: boolean;
  /** Who fills in the part, e.g. "Styrelsen". */
  owner: string;
}) {
  const box = "flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl px-4 py-2.5 text-sm";
  if (!canWrite) {
    return (
      <p className={`${box} bg-surface-muted`}>
        <LockIcon />
        <span>
          {t("idea.role.readerOf", "{owner} fyller i den här delen. Du kan läsa den.").replace("{owner}", owner)}
        </span>
      </p>
    );
  }
  // With several roles, the one that fills in this part is named.
  const own = staff.mine.find((r) => PART_WRITERS[part].includes(r.area)) ?? null;
  return (
    <p className={`${box} bg-[color-mix(in_srgb,var(--primary)_12%,var(--surface))]`}>
      {own ? (
        <span>
          {t("idea.role.youAre", "Du fyller i som")} <strong>{own.name}</strong>.
        </span>
      ) : (
        <>
          <span>
            {t("idea.role.standIn", "Ingen i klubben har rollen ännu, så du fyller i som admin.")}
          </span>
          {isAdmin && (
            <Link href={`/klubb/${clubId}/installningar/roller`} className="text-muted underline">
              {t("idea.role.settingsLink", "Roller och behörigheter")}
            </Link>
          )}
        </>
      )}
    </p>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
