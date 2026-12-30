import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InfoTip } from "@/components/info-tip";
import { SeasonTimeline } from "@/components/season-timeline";
import { EditableText } from "@/components/text-edit";
import { loadPlayers, previousSeasonOf, requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { confirmWindow, dateOf, formatSeasonDate } from "@/lib/season/calendar";
import { canConfirmSquad, loadSeasonCalendar, loadSquadConfirmers, loadSquadDecisions } from "@/lib/season/calendar-data";
import { TruppTabs } from "../trupp-tabs";
import { SquadConfirm, type SquadRow } from "./squad-confirm";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Fastställ truppen – ${APP_NAME}` };

// Trupp › Fastställ truppen: the squad is filled in during preseason and
// confirmed shortly before the league starts. The roles the admin has chosen
// mark each player as staying or not; a player who is not staying leaves the
// squad without being deleted. Everyone else sees where it stands.
export default function ConfirmSquadPage({ params }: PageProps<"/klubb/[clubId]/faststall">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-4 px-4 py-4">
      <TruppTabs />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <ConfirmSquad params={params} />
      </Suspense>
    </main>
  );
}

async function ConfirmSquad({ params }: Pick<PageProps<"/klubb/[clubId]/faststall">, "params">) {
  const { clubId } = await params;
  return <ConfirmSquadKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function ConfirmSquadKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireClubMember(clubId);
  const { supabase, team, season, club } = context;
  if (!team) notFound();
  const today = new Date().toISOString().slice(0, 10);
  const previous = previousSeasonOf(context);

  const [players, calendar, decisions, mayConfirm, confirmerIds, { data: roles }] = await Promise.all([
    loadPlayers(supabase, team.id),
    loadSeasonCalendar(supabase, season?.id),
    season ? loadSquadDecisions(supabase, season.id) : Promise.resolve(new Map()),
    canConfirmSquad(context),
    loadSquadConfirmers(supabase, club.id),
    supabase.from("staff_roles").select("id, name, sort_order").eq("club_id", club.id).order("sort_order"),
  ]);
  // Players marked as not staying are out of the squad but stay on this list, so the mark can be undone.
  const leavingIds = [...decisions].filter(([, s]) => s === "leaving").map(([id]) => id);
  const { data: leaving } = leavingIds.length
    ? await supabase.from("players").select("id, shirt_number, full_name, squad_group").in("id", leavingIds)
    : { data: [] };
  const rows: SquadRow[] = [
    ...players.map((p) => ({ id: p.id, number: p.shirtNumber, name: p.fullName, group: p.squadGroup })),
    ...(leaving ?? [])
      .filter((p) => !players.some((x) => x.id === p.id))
      .map((p) => ({ id: p.id as string, number: p.shirt_number as string | null, name: p.full_name as string, group: p.squad_group })),
  ].map((r) => ({ ...r, decision: decisions.get(r.id) ?? null }));

  const league = calendar ? dateOf(calendar, "league_start") : null;
  const confirm = calendar ? confirmWindow(calendar, today) : null;
  const confirmers = (roles ?? []).filter((r) => confirmerIds.includes(r.id as string)).map((r) => r.name as string);
  const who = [...confirmers, "admins"].join(", ").replace(/, ([^,]*)$/, " och $1");

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-lg font-semibold" {...te("squad.confirm.title", "Fastställ truppen")} />
          <InfoTip label={t("squad.confirm.about", "Om att fastställa truppen")}>
            {t(
              "squad.confirm.intro",
              "Under försäsongen kan truppen vara större än den ni behåller. Strax före seriestarten markerar ni vilka som är kvar. En spelare som inte är kvar försvinner ur truppen men raderas inte: bedömningar och historik finns kvar, och markeringen kan ångras.",
            )}
          </InfoTip>
        </div>
        <p className="text-sm text-muted">
          {league
            ? `${t("squad.confirm.league", "Serien börjar")} ${formatSeasonDate(league)}${
                confirm && confirm.daysLeft > 0 ? ` · ${confirm.daysLeft} ${confirm.daysLeft === 1 ? "dag" : "dagar"} kvar` : ""
              }`
            : t("squad.confirm.noDate", "Ingen seriestart inlagd än.")}
          {" · "}
          {`${t("squad.confirm.who", "Markeras av")} ${who}`}
        </p>
        {context.role === "admin" && (
          <Link href={`/klubb/${clubId}/installningar/sasong`} className="ml-auto inline-flex min-h-11 items-center text-sm font-semibold underline">
            {league ? t("squad.confirm.editDates", "Ändra datum") : t("squad.confirm.addDates", "Lägg in säsongens datum")}
          </Link>
        )}
      </div>
      {calendar && calendar.dates.length > 0 && (
        <div className="card px-4 pt-3 pb-2">
          <SeasonTimeline dates={calendar.dates} today={today} compact />
        </div>
      )}
      {!season ? (
        <p className="text-muted">{t("squad.confirm.noSeason", "Laget har ingen aktiv säsong.")}</p>
      ) : (
        <SquadConfirm
          clubId={clubId}
          rows={rows}
          readOnly={!mayConfirm}
          nextStep={
            context.viewingPast
              ? null
              : {
                  href: `/klubb/${clubId}/spelare`,
                  text: (previous
                    ? t(
                        "squad.confirm.next",
                        "Nästa steg: bedöm spelarna för {season}. Du ser föregående års betyg ({previous}) vid varje betyg.",
                      )
                    : t("squad.confirm.nextFirst", "Nästa steg: bedöm spelarna för {season}.")
                  )
                    .replace("{season}", season.label)
                    .replace("{previous}", previous?.label ?? ""),
                  action: t("squad.confirm.nextAction", "Bedöm spelarna"),
                }
          }
        />
      )}
    </>
  );
}
