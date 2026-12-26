import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { requireAdminClub } from "@/lib/onboarding/club";
import { createClient } from "@/lib/supabase/server";
import { Stepper } from "../../stepper";
import { savePlayers } from "./actions";
import { playersEditorCopy } from "./editor-copy";
import { PlayersEditor } from "./players-editor";

export const metadata: Metadata = { title: `Lägg till spelare – ${APP_NAME}` };

// Reading a photo or PDF with Claude can take a while.
export const maxDuration = 120;

// Kom igång 6: players, read from an uploaded file, typed in or pasted.
export default function PlayersStepPage({ params, searchParams }: PageProps<"/kom-igang/[clubId]/spelare">) {
  return (
    <>
      <Stepper current={6} />
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <PlayersStep params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PlayersStep({ params, searchParams }: PageProps<"/kom-igang/[clubId]/spelare">) {
  const { clubId } = await params;
  const { klubbmarke } = await searchParams;
  const { club, team } = await requireAdminClub(clubId);

  const supabase = await createClient();
  const { data: players } = team
    ? await supabase.from("players").select("shirt_number, full_name").eq("team_id", team.id)
    : { data: [] };
  const existing = (players ?? []).map((p) => ({ shirtNumber: p.shirt_number, fullName: p.full_name }));
  const nextHref = `/kom-igang/${clubId}/ledare`;

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">{t("onboarding.players.title", "Lägg till spelarna")}</h1>
        <p className="mt-2 text-muted">
          {t(
            "onboarding.players.intro",
            "Ladda upp truppen för {team}, klistra in en lista eller skriv in spelarna. Spelarna får inga konton och ser aldrig bedömningarna.",
          ).replace("{team}", team?.name ?? club.name)}
        </p>
      </div>

      {klubbmarke === "fel" && (
        <p role="status" className="card-muted p-3 text-sm">
          {t(
            "onboarding.players.crestFailed",
            "Klubben är skapad, men klubbmärket kunde inte laddas upp. Du kan lägga till det senare.",
          )}
        </p>
      )}

      {existing.length > 0 && (
        <p className="text-sm text-muted">
          {t("onboarding.players.existing", "{count} spelare finns redan i laget. Nya spelare läggs till dem.").replace(
            "{count}",
            String(existing.length),
          )}
        </p>
      )}

      <PlayersEditor
        clubId={clubId}
        existing={existing}
        save={savePlayers.bind(null, clubId)}
        skipHref={nextHref}
        copy={playersEditorCopy({
          skip: t("onboarding.players.skip", "Hoppa över"),
          saveEmpty: t("onboarding.players.saveEmpty", "Lägg till minst en spelare, eller hoppa över steget."),
        })}
      />
    </>
  );
}
