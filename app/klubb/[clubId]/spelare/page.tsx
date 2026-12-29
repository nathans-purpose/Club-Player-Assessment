import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GuardianInfo } from "@/components/guardian-info";
import { loadMyStatuses, loadPlayers, previousSeasonOf, requireClubMember } from "@/lib/assessment/data";
import { type AssessmentStatus, leaderProgress } from "@/lib/calc";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { t, te } from "@/lib/i18n";
import { SQUAD_GROUP_LABELS } from "@/lib/players/squad-groups";
import { guardianInfoCopy } from "@/lib/privacy/guardian";
import { TruppTabs } from "../trupp-tabs";
import { PlayerList, type PlayerListItem } from "./player-list";
import { ProgressBar, progressLabel } from "./progress-bar";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Bedöm spelare – ${APP_NAME}` };

// The leader's way into Spelarkort: every active player with the leader's own
// status (Ej påbörjad / Utkast / Inskickad / Överhoppad).
export default function PlayersPage({ params }: PageProps<"/klubb/[clubId]/spelare">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Players params={params} />
      </Suspense>
    </div>
  );
}

async function Players({ params }: Pick<PageProps<"/klubb/[clubId]/spelare">, "params">) {
  const { clubId } = await params;
  return <PlayersKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function PlayersKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireClubMember(clubId);
  const { supabase, userId, role, club, team, season } = context;
  const previous = previousSeasonOf(context);

  const players = team ? await loadPlayers(supabase, team.id) : [];
  const statusOf = season ? await loadMyStatuses(supabase, season.id, userId) : new Map<string, AssessmentStatus>();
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
        <div className="mt-1 flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-bold" {...te("players.title", "Bedöm spelare")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "players.intro",
                "Bedöm varje spelare på egen hand. Andra ledare ser din bedömning först när du har skickat in den.",
              )}
            />
          </InfoTip>
        </div>
      </div>

      {season && previous && players.length > 0 && progress.done < progress.total && (
        <p className="rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">
          {t(
            "players.newSeason",
            "Säsong {season} är en ny start: bedöm spelarna igen. På varje spelarkort ser du föregående års betyg ({previous}), så du kan ändra det som har ändrats eller ta samma.",
          )
            .replace("{season}", season.label)
            .replace("{previous}", previous.label)}
        </p>
      )}

      {guardian && <GuardianInfo clubId={clubId} text={guardian.text} confirmedOn={null} copy={guardian.copy} />}

      {!season ? (
        <EditableText
          as="p"
          className="card p-4"
          {...te("players.noSeason", "Laget har ingen aktiv säsong ännu.")}
        />
      ) : players.length === 0 ? (
        <section className="card p-6">
          <EditableText
            as="h2"
            className="text-lg font-semibold"
            {...te("players.empty.title", "Inga spelare i laget än")}
          />
          {role === "admin" ? (
            <Link
              href={`/klubb/${clubId}/trupp/lagg-till`}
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
