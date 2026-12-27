import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { playersEditorCopy } from "@/app/kom-igang/[clubId]/spelare/editor-copy";
import { PlayersEditor } from "@/app/kom-igang/[clubId]/spelare/players-editor";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { InfoTip } from "@/components/info-tip";
import { t, te } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { TruppTabs } from "../../trupp-tabs";
import { addSquadPlayers } from "./actions";

export const metadata: Metadata = { title: `Lägg till spelare – ${APP_NAME}` };

// Reading a photo or PDF with Claude can take a while.
export const maxDuration = 120;

// Trupp › Lägg till spelare: the same editor as Kom igång (upload a photo,
// PDF or Excel file, paste a list or type, then check the list before
// saving), but inside the club with the side menu, for the team the admin is
// looking at, and back to the squad list when saved. No onboarding steps.
export default function AddPlayersPage({
  params,
}: PageProps<"/klubb/[clubId]/trupp/lagg-till">) {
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
        <AddPlayers params={params} />
      </Suspense>
    </main>
  );
}

async function AddPlayers({
  params,
}: Pick<PageProps<"/klubb/[clubId]/trupp/lagg-till">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  const { role, club, team } = context;
  // Same rule as the plus button on the squad list.
  if (role !== "admin" || !team || !context.canEditTeam || context.viewingPast)
    notFound();

  const supabase = await createClient();
  const { data: players } = await supabase
    .from("players")
    .select("shirt_number, full_name")
    .eq("team_id", team.id);
  const existing = (players ?? []).map((p) => ({
    shirtNumber: p.shirt_number,
    fullName: p.full_name,
  }));

  return (
    <div className="flex w-full max-w-5xl flex-col gap-4">
      <div>
        <div className="flex items-center gap-2">
          <EditableText
            as="h1"
            className="text-xl font-bold"
            {...te("squad.add.title", "Lägg till spelare")}
          />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            {t(
              "squad.add.intro",
              "Ladda upp en lista, klistra in den eller skriv in spelarna. Kontrollera listan och spara, så hamnar de i truppen för {team}.",
            ).replace("{team}", [club.name, team.name].join(" – "))}
          </InfoTip>
        </div>
        {existing.length > 0 && (
          <p className="mt-1 text-sm text-muted">
            {t(
              "squad.add.existing",
              "{count} spelare finns redan i truppen.",
            ).replace("{count}", String(existing.length))}
          </p>
        )}
      </div>

      <PlayersEditor
        clubId={clubId}
        existing={existing}
        save={addSquadPlayers.bind(null, clubId)}
        skipHref={`/klubb/${clubId}/trupp`}
        copy={playersEditorCopy({
          skip: t("squad.add.cancel", "Avbryt"),
          saveEmpty: t("squad.add.saveEmpty", "Lägg till minst en spelare."),
        })}
      />
    </div>
  );
}
