import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { requireClubAdmin } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadStaff } from "@/lib/playing-idea/data";
import { loadSquadConfirmers } from "@/lib/season/calendar-data";
import { RolesSettings } from "./roles-settings";

export const metadata: Metadata = { title: `Roller och behörigheter – ${APP_NAME}` };

// Roller och behörigheter (admins only): the club's staff roles, who has which
// role, what each role sees of the playing idea, and who may confirm the squad.
export default function RolesPage({ params }: PageProps<"/klubb/[clubId]/installningar/roller">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Roles params={params} />
    </Suspense>
  );
}

async function Roles({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/roller">, "params">) {
  const { clubId } = await params;
  const context = await requireClubAdmin(clubId);
  const [staff, confirmers, boardReaders] = await Promise.all([
    loadStaff(context),
    loadSquadConfirmers(context.supabase, clubId),
    context.supabase.from("club_permissions").select("staff_role_id").eq("club_id", clubId).eq("permission", "read_board"),
  ]);
  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/installningar`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("settings.back", "← Inställningar")}
        </Link>
        <p className="text-sm text-muted">{[context.club.name, context.team?.name].filter(Boolean).join(" · ")}</p>
        <div className="mt-1 flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-bold" {...te("settings.roles", "Roller och behörigheter")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "settings.roles.intro",
                "Varje person har en eller flera roller i klubben. En roll har en nivå och ett område: nivån styr vad man ser uppåt och nedåt, området vilka frågor man svarar på i identiteten. Admin är en behörighet för inställningarna, inte en roll, och öppnar ingenting i identiteten.",
              )}
            />
          </InfoTip>
        </div>
      </div>
      <RolesSettings
        clubId={clubId}
        staff={staff}
        confirmers={confirmers}
        boardReaders={(boardReaders.data ?? []).map((r) => r.staff_role_id as string)}
      />
    </>
  );
}
