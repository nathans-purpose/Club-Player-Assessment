import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GuardianInfo } from "@/components/guardian-info";
import { loadPlayers, requireClubMember } from "@/lib/assessment/data";
import { type AssessmentStatus, leaderProgress } from "@/lib/calc";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { t, te } from "@/lib/i18n";
import { SQUAD_GROUP_LABELS } from "@/lib/players/squad-groups";
import { guardianInfoCopy } from "@/lib/privacy/guardian";
import { TruppTabs } from "../trupp-tabs";
import { PlayerList, type PlayerListItem } from "./player-list";
import { ProgressBar, progressLabel } from "./progress-bar";

export const metadata: Metadata = { title: `Bedöm spelare – ${APP_NAME}` };

// The leader's way into Spelarkort: every active player with the leader's own
// status (Ej påbörjad / Utkast / Inskickad / Överhoppad).
export default function PlayersPage({ params }: PageProps<"/klubb/[clubId]/spelare">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Players params={params} />
    </Suspense>
  );
}

async function Players({ params }: Pick<PageProps<"/klubb/[clubId]/spelare">, "params">) {
  const { clubId } = await params;
  const { supabase, userId, role, club, team, season } = await requireClubMember(clubId);

  const players = team ? await loadPlayers(supabase, team.id) : [];
  const { data: mine } = season
    ? await supabase.from("assessments").select("player_id, status").eq("season_id", season.id).eq("leader_id", userId)
    : { data: [] };
  const statusOf = new Map((mine ?? []).map((a) => [a.player_id as string, a.status as AssessmentStatus]));
  const withStatus = (status: AssessmentStatus) => [...statusOf].filter(([, s]) => s === status).map(([id]) => id);
  const progress = leaderProgress(
    players.map((p) => p.id),
    withStatus("submitted"),
    withStatus("skipped"),
  );

  const items: PlayerListItem[] = players.map((p) => ({ ...p, status: statusOf.get(p.id) ?? "none" }));
  // Teams with players under 18: the admin gets the guardian text until they confirm it was sent.
  const guardian =
    role === "admin" && team?.hasMinors && !team.guardianInfoConfirmedAt
      ? guardianInfoCopy(club.name, team.name)
      : null;

  return (
    <>
      <TruppTabs />
      <div>
        <p className="text-sm text-muted">
          {club.name}
          {team && ` · ${team.name}`}
          {season && ` · ${season.label}`}
        </p>
        <EditableText as="h1" className="mt-1 text-2xl font-bold" {...te("players.title", "Bedöm spelare")} />
        <EditableText
          as="p"
          className="mt-2 text-muted"
          {...te(
            "players.intro",
            "Bedöm varje spelare på egen hand. Andra ledare ser din bedömning först när du har skickat in den.",
          )}
        />
      </div>

      {guardian && <GuardianInfo clubId={clubId} text={guardian.text} confirmedOn={null} copy={guardian.copy} />}

      {!season ? (
        <EditableText
          as="p"
          className="rounded-lg border border-border bg-surface p-4"
          {...te("players.noSeason", "Laget har ingen aktiv säsong ännu.")}
        />
      ) : players.length === 0 ? (
        <section className="rounded-lg border border-border bg-surface p-6">
          <EditableText
            as="h2"
            className="text-lg font-semibold"
            {...te("players.empty.title", "Inga spelare i laget än")}
          />
          {role === "admin" ? (
            <Link
              href={`/kom-igang/${clubId}/spelare`}
              className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90"
            >
              {t("players.empty.add", "Lägg till spelare")}
            </Link>
          ) : (
            <EditableText
              as="p"
              className="mt-2 text-muted"
              {...te("players.empty.leader", "När en admin har lagt till truppen kan du börja bedöma.")}
            />
          )}
        </section>
      ) : (
        <>
          <Link
            href={`/klubb/${clubId}/spelare/ribban`}
            className="flex min-h-14 flex-col justify-center rounded-lg border border-primary bg-primary/10 px-4 py-2 hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
          >
            <span className="font-semibold">{t("players.bar.title", "Sätt ribban först")}</span>
            <span className="text-sm text-muted">
              {t(
                "players.bar.body",
                "Välj vem som är bäst i laget på varje punkt. Då ser du din skala när du bedömer resten, ungefär 2 minuter.",
              )}
            </span>
          </Link>
          <ProgressBar
            done={progress.done}
            total={progress.total}
            label={progressLabel(progress)}
          />
          <PlayerList
            clubId={clubId}
            players={items}
            copy={{
              search: t("players.search", "Sök spelare"),
              searchPlaceholder: t("players.searchPlaceholder", "Namn eller nummer"),
              noMatch: t("players.noMatch", "Ingen spelare matchar sökningen."),
              combined: t("players.combined", "Samlad bedömning"),
              combinedLabel: t("players.combinedLabel", "Samlad bedömning av {name}"),
              status: {
                none: t("players.status.none", "Ej påbörjad"),
                draft: t("players.status.draft", "Utkast"),
                submitted: t("players.status.submitted", "Inskickad"),
                skipped: t("players.status.skipped", "Överhoppad"),
              },
              groups: Object.fromEntries(
                Object.entries(SQUAD_GROUP_LABELS).map(([k, v]) => [k, t(`squadGroup.${k}`, v)]),
              ) as typeof SQUAD_GROUP_LABELS,
            }}
          />
        </>
      )}
    </>
  );
}
