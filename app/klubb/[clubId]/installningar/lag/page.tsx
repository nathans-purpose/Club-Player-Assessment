import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { requireClubAdmin } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadStaff } from "@/lib/playing-idea/data";
import { TeamsSettings, type AccessMember, type SettingsTeam } from "./teams-settings";

export const metadata: Metadata = { title: `Lag och åtkomst – ${APP_NAME}` };

// Inställningar › Lag och åtkomst (admins only): the club's teams in order,
// adding teams, and who works in or may look at which team.
export default function TeamsPage({ params }: PageProps<"/klubb/[clubId]/installningar/lag">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Teams params={params} />
    </Suspense>
  );
}

async function Teams({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/lag">, "params">) {
  const { clubId } = await params;
  const context = await requireClubAdmin(clubId);
  const { supabase } = context;
  const [{ data: teamRows }, { data: memberRows }, { data: accessRows }, { data: playerRows }, staff] = await Promise.all([
    supabase
      .from("teams")
      .select("id, name, game_format, has_minors, guardian_info_confirmed_at")
      .eq("club_id", clubId)
      .order("sort_order")
      .order("created_at"),
    supabase.from("club_members").select("user_id, role, all_teams").eq("club_id", clubId),
    supabase.from("team_access").select("team_id, user_id, level").eq("club_id", clubId),
    supabase.from("players").select("team_id").eq("is_active", true),
    loadStaff(context),
  ]);
  const playerCount = new Map<string, number>();
  for (const p of playerRows ?? []) playerCount.set(p.team_id as string, (playerCount.get(p.team_id as string) ?? 0) + 1);
  const teams: SettingsTeam[] = (teamRows ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    gameFormat: row.game_format as number,
    hasMinors: row.has_minors as boolean,
    guardianPending: Boolean(row.has_minors && !row.guardian_info_confirmed_at),
    players: playerCount.get(row.id as string) ?? 0,
  }));
  const roleNames = new Map(staff.roles.map((r) => [r.id, r.name]));
  const staffOf = new Map(staff.members.map((m) => [m.userId, m]));
  const members: AccessMember[] = (memberRows ?? [])
    .map((m) => {
      const person = staffOf.get(m.user_id as string);
      const access: Record<string, "member" | "viewer"> = {};
      for (const a of accessRows ?? []) if (a.user_id === m.user_id) access[a.team_id as string] = a.level as "member" | "viewer";
      return {
        userId: m.user_id as string,
        name: person?.name ?? "Okänd",
        roleName: person?.roleId ? (roleNames.get(person.roleId) ?? null) : null,
        isAdmin: m.role === "admin",
        isMe: m.user_id === context.userId,
        allTeams: m.all_teams as boolean,
        access,
      };
    })
    .sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.name.localeCompare(b.name, "sv"));

  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/installningar`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("settings.back", "← Inställningar")}
        </Link>
        <p className="text-sm text-muted">{context.club.name}</p>
        <div className="mt-1 flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-bold" {...te("settings.teams", "Lag och åtkomst")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "settings.teams.intro",
                "Föreningens lag, från A-laget ner till de yngsta. Ordningen här är ordningen i bytesknappen högst upp. Under lagen bestämmer du vem som arbetar i vilket lag och vem som bara får titta.",
              )}
            />
          </InfoTip>
        </div>
      </div>
      <TeamsSettings clubId={clubId} teams={teams} members={members} />
    </>
  );
}
