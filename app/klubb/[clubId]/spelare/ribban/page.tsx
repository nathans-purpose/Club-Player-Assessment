import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadCategories, loadLeaderScale, loadPlayers, requireClubMember } from "@/lib/assessment/data";
import { ratingColumns } from "@/lib/assessment/scale";
import type { AssessmentStatus } from "@/lib/calc";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { t, te } from "@/lib/i18n";
import { loadStaff } from "@/lib/playing-idea/data";
import { topScoreAttributes } from "@/lib/playing-idea/rating";
import { TopScores } from "./top-scores";

export const metadata: Metadata = { title: `Sätt ribban – ${APP_NAME}` };

// "Sätt ribban": before rating players one by one, the leader rates the best
// player in the squad on each rating. That sets the top of the leader's scale,
// which the player card then shows next to every rating.
export default function TopScoresPage({ params }: PageProps<"/klubb/[clubId]/spelare/ribban">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <SetTheBar params={params} />
      </Suspense>
    </div>
  );
}

async function SetTheBar({ params }: Pick<PageProps<"/klubb/[clubId]/spelare/ribban">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  const { supabase, userId, team, season } = context;
  if (!team || !season) notFound();

  const [players, categories, { data: mine }] = await Promise.all([
    loadPlayers(supabase, team.id),
    loadCategories(supabase, team.id),
    supabase.from("assessments").select("player_id, status").eq("season_id", season.id).eq("leader_id", userId),
  ]);
  const scale = await loadLeaderScale(supabase, season.id, userId, players);
  // With a requirement profile the bar is set on the important attributes.
  const ratings = categories.profile
    ? topScoreAttributes(categories.profile, (await loadStaff(context)).me?.area ?? null)
    : categories.form;
  const skipped = (mine ?? []).filter((a) => (a.status as AssessmentStatus) === "skipped").map((a) => a.player_id);

  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/spelare`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("bar.back", "← Alla spelare")}
        </Link>
        <div className="flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-bold" {...te("bar.title", "Sätt ribban")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "bar.intro",
                "Välj vem som är bäst i laget på varje punkt och ge spelaren ett betyg. Då har du en fast skala att jämföra mot när du sedan bedömer en spelare i taget. Betyget räknas som din bedömning av den spelaren, så du behöver inte ge det igen.",
              )}
            />
          </InfoTip>
        </div>
      </div>

      {players.length === 0 ? (
        <p className="card p-4">
          {t("bar.empty", "Det finns inga spelare i laget än.")}
        </p>
      ) : (
        <TopScores
          clubId={clubId}
          ratings={ratingColumns(ratings)}
          players={players.filter((p) => !skipped.includes(p.id))}
          scale={scale}
          copy={{
            best: t("bar.best", "Bäst i laget"),
            bestSoFar: t("bar.bestSoFar", "Din högsta hittills: {name} med {score}."),
            search: t("bar.search", "Sök spelare"),
            searchPlaceholder: t("bar.searchPlaceholder", "Namn eller nummer"),
            noMatch: t("bar.noMatch", "Ingen spelare matchar sökningen."),
            scoreFor: t("bar.scoreFor", "Vilket betyg får {name}?"),
            ratingsHint: t("card.ratings.hint", "1 är svagast och 10 är bäst i laget."),
            choosePlayer: t("bar.choosePlayer", "Välj en spelare och ett betyg först."),
            save: t("bar.save", "Spara och nästa →"),
            saving: t("card.saving", "Sparar …"),
            skip: t("bar.skip", "Hoppa över punkten"),
            previous: t("bar.previous", "← Föregående"),
            stepOf: t("bar.stepOf", "Punkt {n} av {total}"),
            doneTitle: t("bar.doneTitle", "Ribban är satt"),
            doneBody: t(
              "bar.doneBody",
              "Nu bedömer du en spelare i taget. Vid varje betyg ser du din egen skala: de högsta och lägsta hittills och var spelaren hamnar.",
            ),
            start: t("bar.start", "Börja bedöma spelare"),
            again: t("bar.again", "Gå igenom punkterna igen"),
          }}
        />
      )}
    </>
  );
}
