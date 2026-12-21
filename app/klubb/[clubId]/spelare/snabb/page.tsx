import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  ASSESSMENT_SELECT,
  type AssessmentRow,
  loadCategories,
  loadPhases,
  loadPlayers,
  loadPositionTargets,
  requireClubMember,
  toPayloadFromRow,
} from "@/lib/assessment/data";
import { fromPayload } from "@/lib/assessment/form";
import { ATTENDANCE_LABELS, ATTENDANCE_VALUES } from "@/lib/calc";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { t, te } from "@/lib/i18n";
import { SQUAD_GROUP_LABELS } from "@/lib/players/squad-groups";
import { POSITION_CODES, POSITION_LABELS, POSITION_LEVEL_LABELS, type PositionCode } from "@/lib/positions";
import { QuickTable, type QuickPlayer } from "./quick-table";

export const metadata: Metadata = { title: `Snabbtabell – ${APP_NAME}` };

// Snabbtabell: the leader assesses the whole squad on one page, with the same
// answers as Spelarkort. Wide screens get a table (a row per player, a column
// per rating); every screen can go one question at a time for all players.
export default function QuickTablePage({ params }: PageProps<"/klubb/[clubId]/spelare/snabb">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Quick params={params} />
    </Suspense>
  );
}

async function Quick({ params }: Pick<PageProps<"/klubb/[clubId]/spelare/snabb">, "params">) {
  const { clubId } = await params;
  const { supabase, userId, team, season } = await requireClubMember(clubId);
  if (!team || !season) notFound();

  const [players, categories, phases, targets, { data: mine }] = await Promise.all([
    loadPlayers(supabase, team.id),
    loadCategories(supabase, team.id),
    loadPhases(supabase, season.id),
    loadPositionTargets(supabase, team.id),
    supabase
      .from("assessments")
      .select(ASSESSMENT_SELECT)
      .eq("season_id", season.id)
      .eq("leader_id", userId)
      .returns<AssessmentRow[]>(),
  ]);
  const byPlayer = new Map((mine ?? []).map((row) => [row.player_id, row]));

  const rows: QuickPlayer[] = players.map((p) => {
    const row = byPlayer.get(p.id);
    return {
      ...p,
      saved: row?.status ?? "none",
      initial: row ? fromPayload(toPayloadFromRow(row)) : { positions: {}, scores: {}, attendance: {}, comment: "" },
    };
  });
  // The team's positions, plus any a leader chose before they were hidden.
  const shown = new Set<PositionCode>([
    ...(targets.length > 0 ? targets.map((p) => p.code) : POSITION_CODES),
    ...rows.flatMap((r) => Object.keys(r.initial.positions) as PositionCode[]),
  ]);
  const positions = POSITION_CODES.filter((code) => shown.has(code));
  const listHref = `/klubb/${clubId}/spelare`;

  return (
    <>
      <div>
        <Link href={listHref} className="inline-flex min-h-11 items-center text-sm underline">
          {t("quick.back", "← Alla spelare")}
        </Link>
        <EditableText as="h1" className="text-2xl font-bold" {...te("quick.title", "Snabbtabell")} />
        <EditableText
          as="p"
          className="mt-2 text-muted"
          {...te(
            "quick.intro",
            "Bedöm alla spelare på en sida. Det är samma frågor som på spelarkortet. Jämför gärna spelarna med varandra, en fråga i taget.",
          )}
        />
      </div>

      {players.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-4">
          {t("quick.empty", "Det finns inga spelare i laget än.")}
        </p>
      ) : (
        <QuickTable
          clubId={clubId}
          players={rows}
          categories={categories.form}
          phases={phases}
          positions={positions}
          copy={{
            viewTable: t("quick.view.table", "Tabell"),
            viewStep: t("quick.view.step", "En fråga i taget"),
            viewLabel: t("quick.view.label", "Visa som"),
            question: t("quick.step.question", "Fråga"),
            previous: t("quick.step.previous", "← Föregående"),
            next: t("quick.step.next", "Nästa →"),
            stepOf: t("quick.step.of", "{n} av {total}"),
            player: t("quick.player", "Spelare"),
            positions: t("card.positions.title", "Positioner"),
            positionsHint: t(
              "quick.positions.hint",
              "Tryck på en position för att stega Naturlig → Funkar bra → Kan spela → ingen.",
            ),
            positionNone: t("card.positions.none", "inte vald"),
            noPositions: t("quick.positions.none", "Inga valda"),
            attendance: t("card.attendance.title", "Träningsnärvaro"),
            attendanceHint: t("card.attendance.hint", "Valfritt. Svara ”Vet ej” om du inte vet."),
            unknown: t("card.attendance.unknown", "Vet ej"),
            comment: t("card.comment.title", "Kommentar"),
            commentHint: t("card.comment.hint", "Valfritt. De andra ledarna ser kommentaren när du har skickat in."),
            more: t("quick.more", "Mer"),
            moreLabel: t("quick.moreLabel", "Positioner, närvaro och kommentar för {name}"),
            done: t("quick.done", "Klar"),
            scoreLabel: t("quick.scoreLabel", "{question} för {name}, 1–10"),
            scoreHint: t(
              "quick.scoreHint",
              "Skriv 1–10 och gå vidare med Tab eller Enter (Enter går nedåt). 1 är svagast och 10 är bäst i laget.",
            ),
            ratingsHint: t("card.ratings.hint", "1 är svagast och 10 är bäst i laget."),
            answered: t("quick.answered", "{done} av {total}"),
            status: {
              none: t("players.status.none", "Ej påbörjad"),
              draft: t("players.status.draft", "Utkast"),
              ready: t("quick.status.ready", "Klar att skicka"),
              submitted: t("players.status.submitted", "Inskickad"),
              skipped: t("players.status.skipped", "Överhoppad"),
            },
            skippedHint: t("quick.skippedHint", "Öppna spelarkortet för att bedöma ändå."),
            submittedHint: t("quick.submittedHint", "Ändringar i inskickade spelare sparas när du skickar in igen."),
            readyCount: t("quick.readyCount", "{count} klara att skicka in"),
            noneReady: t("quick.noneReady", "Fyll i positioner och alla betyg för en spelare så kan du skicka in."),
            submit: t("quick.submit", "Skicka in {count}"),
            submitting: t("card.submitting", "Skickar …"),
            submittedCount: t("quick.submittedCount", "{count} skickades in."),
            failedCount: t("quick.failedCount", "{count} kunde inte skickas in: {names}."),
            saving: t("card.saving", "Sparar …"),
            saved: t("card.saved", "Sparat"),
            saveFailed: t("card.saveFailed", "Kunde inte spara. Försöker igen när du ändrar något."),
            openCard: t("quick.openCard", "Öppna spelarkortet för {name}"),
            levels: Object.fromEntries(
              Object.entries(POSITION_LEVEL_LABELS).map(([k, v]) => [k, t(`positionLevel.${k}`, v)]),
            ) as typeof POSITION_LEVEL_LABELS,
            positionLabels: Object.fromEntries(
              Object.entries(POSITION_LABELS).map(([k, v]) => [k, t(`position.${k}`, v)]),
            ) as typeof POSITION_LABELS,
            attendanceOptions: ATTENDANCE_VALUES.map((value) => ({
              value,
              label: t(`attendance.${value}`, ATTENDANCE_LABELS[value]),
            })),
            groups: Object.fromEntries(
              Object.entries(SQUAD_GROUP_LABELS).map(([k, v]) => [k, t(`squadGroup.${k}`, v)]),
            ) as typeof SQUAD_GROUP_LABELS,
          }}
        />
      )}
    </>
  );
}
