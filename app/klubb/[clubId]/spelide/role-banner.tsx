import Link from "next/link";
import { t } from "@/lib/i18n";
import type { Staff } from "@/lib/playing-idea/data";
import { PART_LABELS, PARTS, PART_WRITERS } from "@/lib/playing-idea/staff";

/** "Du svarar som Huvudtränare": the role comes from the account, never picked here. */
export function RoleBanner({ staff, clubId, isAdmin }: { staff: Staff; clubId: string; isAdmin: boolean }) {
  const me = staff.me;
  if (!me) {
    return (
      <p className="rounded-xl border border-border bg-surface-muted p-4">
        {isAdmin ? (
          <>
            {t("idea.role.noneAdmin", "Du har ingen roll i klubben ännu. Ge dig själv en under ")}
            <Link href={`/klubb/${clubId}/installningar/roller`} className="underline">
              {t("idea.role.settingsLink", "Roller och behörigheter")}
            </Link>
            .
          </>
        ) : (
          t("idea.role.none", "Du har ingen roll i klubben ännu. Be en admin att ge dig en.")
        )}
      </p>
    );
  }
  const own = PARTS.filter((p) => PART_WRITERS[p].includes(me.area)).map((p) => PART_LABELS[p].toLowerCase());
  return (
    <p className="flex flex-wrap items-center gap-x-2 rounded-xl bg-[color-mix(in_srgb,var(--primary)_12%,var(--surface))] p-4">
      <span>
        {t("idea.role.youAre", "Du svarar som")} <strong>{me.name}</strong>.
      </span>
      <span className="text-muted">
        {own.length > 0
          ? t("idea.role.yourParts", "Du fyller i {parts}. Resten fylls i av andra roller.").replace("{parts}", own.join(" och "))
          : t("idea.role.readOnly", "Din roll läser spelidén men fyller inte i någon del.")}
      </span>
    </p>
  );
}
