import type { Metadata } from "next";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { leaderProgress } from "@/lib/calc";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { POSITION_LABELS } from "@/lib/positions";
import { SQUAD_GROUP_LABELS } from "@/lib/players/squad-groups";
import { requireClubMember } from "@/lib/assessment/data";
import { loadSquadList } from "@/lib/squad/list-data";
import { TruppTabs } from "../trupp-tabs";
import { AssessSearch } from "./assess-search";
import { SquadListView, type SquadListCopy } from "./squad-list";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Trupp – ${APP_NAME}` };

// Trupp's first page: the whole squad as small tiles, goalkeepers first and
// forwards last, with position, matches played and training sessions attended. The data about the team as a whole lives in Datahub. The search
// box assesses (and, for admins, adds) players straight from here.
export default function SquadPage({
  params,
}: PageProps<"/klubb/[clubId]/trupp">) {
  return (
    <main className="mx-auto flex w-full flex-col gap-3 px-4 py-3">
      <TruppTabs />
      <Suspense
        fallback={
          <p className="loading-note text-muted">
            {t("common.loading", "Laddar …")}
          </p>
        }
      >
        <Squad params={params} />
      </Suspense>
    </main>
  );
}

async function Squad({ params }: Pick<PageProps<"/klubb/[clubId]/trupp">, "params">) {
  const { clubId } = await params;
  return <SquadKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function SquadKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireClubMember(clubId);
  const { role, club, team, season } = context;
  const title = te("squad.list.title", "Truppen");

  if (!team) {
    return (
      <>
        <EditableText as="h1" className="text-xl font-bold" {...title} />
        <EditableText
          as="p"
          className="card p-4"
          {...te("players.noSeason", "Laget har ingen aktiv säsong ännu.")}
        />
      </>
    );
  }

  const list = await loadSquadList({ ...context, team });
  const progress = leaderProgress(
    list.rows.map((r) => r.id),
    list.rows.filter((r) => r.status === "submitted").map((r) => r.id),
    list.rows.filter((r) => r.status === "skipped").map((r) => r.id),
  );
  const status = {
    none: t("players.status.none", "Ej påbörjad"),
    draft: t("players.status.draft", "Utkast"),
    submitted: t("players.status.submitted", "Inskickad"),
    skipped: t("players.status.skipped", "Överhoppad"),
  };

  const copy: SquadListCopy = {
    caption: t(
      "squad.list.caption",
      "Hela truppen, från målvakter till anfallare",
    ),
    count: t("squad.list.count", "{n} spelare"),
    countFiltered: t("squad.list.countFiltered", "{n} av {total} spelare"),
    about: t("squad.list.about", "Om listan"),
    filter: {
      button: t("squad.filter.button", "Filtrera"),
      title: t("squad.filter.title", "Filtrera truppen"),
      text: t("squad.filter.text", "Namn eller nummer"),
      textPlaceholder: t(
        "squad.filter.textPlaceholder",
        "Till exempel Anna eller 9",
      ),
      position: t("squad.filter.position", "Position"),
      allPositions: t("squad.filter.allPositions", "Alla positioner"),
      lines: t("squad.filter.lines", "Lagdel"),
      exact: t("squad.filter.exact", "Position"),
      age: t("squad.filter.age", "Ålder"),
      from: t("squad.filter.from", "Från"),
      to: t("squad.filter.to", "Till"),
      matchesMin: t("squad.filter.matchesMin", "Minst antal matcher"),
      trainingMin: t("squad.filter.trainingMin", "Träningsnärvaro minst"),
      any: t("squad.filter.any", "Alla"),
      clear: t("squad.filter.clear", "Rensa filter"),
      noMatch: t("squad.filter.noMatch", "Ingen spelare matchar filtret."),
    },
    aboutBody: t(
      "squad.list.aboutBody2",
      "Spelarna står i ordning från målvakter till anfallare; en annan ordning väljs under Filtrera. Positionen är den naturliga position ledarna har gett i bedömningarna, annars lagdelen från spelarlistan. Tryck på en spelare för att bedöma, eller för att se profilen när din bedömning är inskickad. Personikonen öppnar profilen direkt.",
    ),
    matchesFrom: {
      reports: t(
        "squad.list.matchesReports",
        "Matcher räknas från matchrapporterna i Match: startat eller fått speltid.",
      ),
      imported: t(
        "squad.list.matchesImported",
        "Matcher kommer från den inlästa statistiken tills en matchrapport finns.",
      ),
    },
    trainingFrom: {
      sessions: t(
        "squad.list.trainingSessions2",
        "Träningar är hur många av säsongens {n} pass i Träning spelaren var med på.",
      ),
      assessed: t(
        "squad.list.trainingAssessed",
        "Träning är ledarnas uppskattade närvaro i bedömningarna, tills pass registreras under Träning.",
      ),
    },
    tile: {
      matches: t("squad.tile.matches", "Matcher"),
      trainings: t("squad.tile.trainings", "Träningar"),
      attendance: t("squad.tile.attendance", "Närvaro"),
      of: t("squad.tile.of", "av {n}"),
      profile: t("squad.tile.profile", "Visa profilen"),
    },
    sort: {
      label: t("squad.sort.label", "Sortera"),
      line: t("squad.sort.line", "Position, målvakter först"),
      number: t("squad.sort.number", "Nummer"),
      name: t("squad.sort.name", "Namn"),
      matches: t("squad.sort.matches", "Flest matcher"),
      training: t("squad.sort.training", "Flest träningar"),
    },
    empty: t("squad.list.empty", "Inga spelare i truppen än."),
    noPosition: t("squad.list.noPosition", "Ingen position än"),
    status,
    positions: Object.fromEntries(
      Object.entries(POSITION_LABELS).map(([k, v]) => [
        k,
        t(`position.${k}`, v),
      ]),
    ) as SquadListCopy["positions"],
    groups: Object.fromEntries(
      Object.entries(SQUAD_GROUP_LABELS).map(([k, v]) => [
        k,
        t(`squadGroup.${k}`, v),
      ]),
    ) as SquadListCopy["groups"],
  };

  return (
    <>
      {/* The tabs already say where you are; the heading is for screen readers. */}
      <EditableText as="h1" className="sr-only" {...title} />
      <SquadListView
        clubId={clubId}
        list={list}
        canAssess={season !== null}
        copy={copy}
        kicker={[club.name, team.name, season?.label]
          .filter(Boolean)
          .join(" · ")}
        actions={
          season && (
            <AssessSearch
              clubId={clubId}
              players={list.rows.map((r) => ({
                id: r.id,
                shirtNumber: r.shirtNumber,
                fullName: r.fullName,
                status: r.status,
              }))}
              done={progress.done}
              total={progress.total}
              addHref={
                role === "admin" && !context.viewingPast && context.canEditTeam
                  ? `/klubb/${clubId}/trupp/lagg-till`
                  : null
              }
              copy={{
                label: t("overview.assess.label", "Bedöm en spelare"),
                placeholder: t(
                  "overview.assess.placeholder",
                  "Bedöm spelare: sök namn eller nr",
                ),
                left: t("overview.assess.left", "Kvar att bedöma"),
                noMatch: t("overview.assess.noMatch", "Ingen spelare matchar."),
                allDone: t(
                  "overview.assess.allDone",
                  "Du har bedömt alla spelare.",
                ),
                progress: t(
                  "overview.assess.progress",
                  "{done} av {total} bedömda",
                ),
                add: t("overview.assess.add", "Lägg till spelare"),
                status,
              }}
            />
          )
        }
      />
    </>
  );
}
