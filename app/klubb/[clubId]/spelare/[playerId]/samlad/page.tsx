import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { levelBackground, Pitch, pitchSpotStyle } from "@/components/pitch";
import {
  ASSESSMENT_SELECT,
  type AssessmentRow,
  isUuid,
  loadCategories,
  loadPhases,
  loadPositionTargets,
  requireClubMember,
  toCalcAssessment,
} from "@/lib/assessment/data";
import {
  attributeT,
  isLowAttendance,
  type LeaderScore,
  phaseAttendance,
  scaleColor,
  type ScoreSummary,
  summarizePlayer,
  summarizePositions,
} from "@/lib/calc";
import { APP_NAME } from "@/lib/config";
import { formatPercent, formatScore } from "@/lib/format";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { t, te } from "@/lib/i18n";
import { SQUAD_GROUP_LABELS, type SquadGroup } from "@/lib/players/squad-groups";
import { ATTRIBUTES, POSITION_GROUP_LABELS } from "@/lib/playing-idea/attributes";
import { averageScores, fitScore, playerGroups, profileAttributes } from "@/lib/playing-idea/fit";
import { POSITION_CODES, POSITION_LABELS, POSITION_LEVEL_LABELS, type PositionCode } from "@/lib/positions";
import { playerAttendance, sessionsInPhase } from "@/lib/staff-tabs/fitness";
import { loadSeasonTraining } from "@/lib/staff-tabs/season-training";
import { SendInMessage } from "../../../meddelanden/send-link";

export const metadata: Metadata = { title: `Samlad bedömning – ${APP_NAME}` };

// The combined view of one player. A leader sees it only after submitting
// their own assessment of the player, so they are not swayed beforehand.
export default function CombinedPage({ params }: PageProps<"/klubb/[clubId]/spelare/[playerId]/samlad">) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Combined params={params} />
      </Suspense>
    </div>
  );
}

async function Combined({ params }: Pick<PageProps<"/klubb/[clubId]/spelare/[playerId]/samlad">, "params">) {
  const { clubId, playerId } = await params;
  const context = await requireClubMember(clubId);
  const { supabase, userId, club, team, season } = context;
  // The club can hide who gave which score; then only averages and spread show.
  const anonymous = club.anonymousLeaderView;
  if (!team || !season || !isUuid(playerId)) notFound();

  const [{ data: player }, categories, phases, targets, { data: rows }, sessions] = await Promise.all([
    supabase
      .from("players")
      .select("id, shirt_number, full_name, squad_group")
      .eq("id", playerId)
      .eq("team_id", team.id)
      .maybeSingle(),
    loadCategories(supabase, team.id),
    loadPhases(supabase, season.id),
    loadPositionTargets(supabase, team.id),
    supabase
      .from("assessments")
      .select(ASSESSMENT_SELECT)
      .eq("season_id", season.id)
      .eq("player_id", playerId)
      .eq("status", "submitted")
      .order("submitted_at")
      .returns<AssessmentRow[]>(),
    loadSeasonTraining({ ...context, team, season }),
  ]);
  if (!player) notFound();

  const assessments = rows ?? [];
  const cardHref = `/klubb/${clubId}/spelare/${playerId}`;
  if (!assessments.some((a) => a.leader_id === userId)) redirect(cardHref);

  const { data: profiles } = anonymous
    ? { data: [] }
    : await supabase
        .from("profiles")
        .select("id, full_name")
        .in(
          "id",
          assessments.map((a) => a.leader_id),
        );
  const you = t("combined.you", "Du");
  const nameOf = (leaderId: string) => {
    if (leaderId === userId) return you;
    const profile = profiles?.find((p) => p.id === leaderId);
    return profile?.full_name || t("combined.leader", "Ledare");
  };

  const calc = assessments.map(toCalcAssessment);
  const summary = summarizePlayer(categories.all, calc);
  const positions = summarizePositions(calc);
  const leaders = summary.submittedCount;
  const squadGroup = player.squad_group as SquadGroup | null;
  const disagreements = summary.categories.filter((c) => c.disagreement).length;

  // Training attendance comes from Träning's sessions: the whole season, then
  // each phase that has dates. Before any session is registered, the leaders'
  // estimates from earlier assessments are shown per phase.
  const training = sessions ?? [];
  const attendanceRows: { id: string; name: string; value: number | null }[] =
    training.length > 0
      ? [
          { id: "season", name: t("combined.attendanceSeason", "Hela säsongen"), value: playerAttendance(training, playerId) },
          ...phases.flatMap((phase) => {
            const inPhase = sessionsInPhase(training, phase);
            return inPhase.length > 0 ? [{ id: phase.id, name: phase.name, value: playerAttendance(inPhase, playerId) }] : [];
          }),
        ]
      : phases
          .map((phase) => ({ id: phase.id, name: phase.name, value: phaseAttendance(calc, phase.id) }))
          .filter((row) => row.value !== null);

  const levelLabel = (level: 1 | 2 | 3) => t(`positionLevel.${level}`, POSITION_LEVEL_LABELS[level]);
  const positionLabel = (code: PositionCode) => t(`position.${code}`, POSITION_LABELS[code]);
  const positionByCode = new Map(positions.map((p) => [p.code, p]));
  const pitchCodes = POSITION_CODES.filter((code) => positionByCode.has(code) || targets.some((p) => p.code === code));
  const comments = assessments.filter((a) => a.comment);
  const spreadLabel = t("combined.spread", "Spridning {min}–{max}");

  // "Passar identiteten": the leaders' attribute scores against the requirement
  // profile of the player's main position.
  const profile = categories.profile;
  const attributeRows = assessments.flatMap((a) => a.assessment_attribute_scores ?? []);
  const ideaGroup = playerGroups(
    Object.fromEntries(positions.map((p) => [p.code, p.level])) as Partial<Record<PositionCode, 1 | 2 | 3>>,
    squadGroup,
  ).find((g) => profile && Object.keys(profile[g]).length > 0);
  const ideaAverages = averageScores(attributeRows);
  const ideaFit = profile && ideaGroup ? fitScore(profile[ideaGroup], ideaAverages) : null;

  return (
    <>
      <div>
        <div className="flex flex-wrap gap-x-4">
          <Link href={`/klubb/${clubId}/spelare`} className="inline-flex min-h-11 items-center text-sm underline">
            {t("card.back", "← Alla spelare")}
          </Link>
          <Link href={cardHref} className="inline-flex min-h-11 items-center text-sm underline">
            {t("combined.yourAssessment", "Din bedömning")}
          </Link>
          <span className="ml-auto">
            <SendInMessage clubId={clubId} attach={`assessment:${playerId}`} />
          </span>
        </div>
        <EditableText as="p" className="text-sm text-muted" {...te("combined.kicker", "Samlad bedömning")} />
        <h1 className="text-2xl font-bold">
          {player.shirt_number && <span className="mr-2 font-mono text-muted">{player.shirt_number}</span>}
          {player.full_name}
        </h1>
        <p className="mt-1 text-muted">
          {[squadGroup ? t(`squadGroup.${squadGroup}`, SQUAD_GROUP_LABELS[squadGroup]) : null, season.label]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>

      <section aria-labelledby="totals-heading" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <h2 id="totals-heading" className="sr-only">
          {t("combined.totals", "Sammanfattning")}
        </h2>
        <Tile label={t("combined.total", "Totalt snitt")}>
          <ScoreValue value={summary.totalAverage} large />
        </Tile>
        <Tile label={t("combined.assessments", "Bedömningar")}>
          <span className="text-2xl font-bold">{leaders}</span>
          {summary.fewAssessments && (
            <span className="mt-1 block text-sm text-muted">{t("combined.few", "få bedömningar")}</span>
          )}
        </Tile>
        <Tile label={t("combined.mainPosition", "Huvudposition")}>
          <span className="text-lg font-bold">{positions[0] ? positionLabel(positions[0].code) : "–"}</span>
        </Tile>
        <Tile label={t("combined.disagreements", "Oeniga")}>
          <span className="text-2xl font-bold">{disagreements}</span>
          {disagreements > 0 && (
            <span className="mt-1 block text-sm text-muted">
              {t("combined.disagreementsHint", "kategorier att diskutera")}
            </span>
          )}
        </Tile>
      </section>

      <section aria-labelledby="positions-heading" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <EditableText
            as="h2"
            id="positions-heading"
            className="text-lg font-semibold"
            {...te("combined.positions", "Positioner")}
          />
          <InfoTip label={t("common.explain", "Förklaring")}>
            <EditableText
              as="p"
              {...te(
                "combined.positionsHint",
                "Färgen visar snittnivån. Siffran visar hur många ledare som valde positionen.",
              )}
            />
          </InfoTip>
        </div>
        <Pitch label={t("combined.pitch", "Positioner på planen")}>
          {pitchCodes.map((code) => {
            const p = positionByCode.get(code);
            return (
              <span
                key={code}
                aria-hidden="true"
                style={{ ...pitchSpotStyle(code), background: levelBackground(p?.level) }}
                className={`absolute flex size-11 flex-col items-center justify-center rounded-full border-2 text-xs font-bold leading-none ${
                  p ? "border-white text-on-scale shadow-md" : "border-white/50 text-white/70"
                }`}
              >
                {code}
                {p && (
                  <span className="mt-0.5 text-[10px] font-semibold">
                    {p.count}/{leaders}
                  </span>
                )}
              </span>
            );
          })}
        </Pitch>
        {positions.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm">
            {positions.map((p) => (
              <li key={p.code} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full border border-border"
                  style={{ background: levelBackground(p.level) }}
                />
                <span>
                  <span className="font-medium">{positionLabel(p.code)}</span>: {levelLabel(p.level)} (
                  {t("combined.positionCount", "{count} av {total} ledare")
                    .replace("{count}", String(p.count))
                    .replace("{total}", String(leaders))}
                  )
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EditableText
            as="p"
            className="text-sm text-muted"
            {...te("combined.noPositions", "Inga positioner valda.")}
          />
        )}
      </section>

      {attendanceRows.length > 0 && (
        <section aria-labelledby="attendance-heading" className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <EditableText
              as="h2"
              id="attendance-heading"
              className="text-lg font-semibold"
              {...te("combined.attendance", "Träningsnärvaro")}
            />
            <InfoTip label={t("common.explain", "Förklaring")}>
              {training.length > 0
                ? t("combined.attendanceFromSessions", "Räknas från de {n} pass som registrerats under Träning.").replace(
                    "{n}",
                    String(training.length),
                  )
                : t(
                    "combined.attendanceEstimated",
                    "Ledarnas uppskattning från tidigare bedömningar. Räknas från passen under Träning så fort de registreras.",
                  )}
            </InfoTip>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {attendanceRows.map((row) => {
              const low = isLowAttendance(row.value);
              return (
                <li
                  key={row.id}
                  className={`rounded-lg border p-3 ${low ? "border-danger/50 bg-danger/10" : "border-border bg-surface"}`}
                >
                  <span className="block text-sm text-muted">{row.name}</span>
                  <span className="text-xl font-bold">{formatPercent(row.value)}</span>
                  {low && (
                    <span className="ml-2 text-sm font-medium text-danger">{t("combined.lowAttendance", "Låg")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {profile && ideaGroup && ideaFit && (
        <section aria-labelledby="idea-heading" className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <h2 id="idea-heading" className="text-lg font-semibold">
              {t("combined.idea", "Passar identiteten")}
            </h2>
            <InfoTip label={t("common.explain", "Förklaring")}>
              {t(
                "combined.ideaHint",
                "Snittet av ledarnas betyg på det identiteten kräver av en {group}. Viktiga egenskaper väger dubbelt.",
              ).replace("{group}", t(`positionGroup.${ideaGroup}`, POSITION_GROUP_LABELS[ideaGroup]).toLowerCase())}
            </InfoTip>
          </div>
          <Tile label={t("combined.ideaFit", "Passar identiteten")}>
            <ScoreValue value={ideaFit.score} large />
            <span className="mt-1 block text-sm text-muted">
              {t("combined.ideaOf", "utifrån {rated} av {total} egenskaper")
                .replace("{rated}", String(ideaFit.rated))
                .replace("{total}", String(ideaFit.total))}
            </span>
          </Tile>
          <ul className="flex flex-col divide-y divide-border card-inset">
            {profileAttributes(profile[ideaGroup]).map(({ key, importance }) => (
              <li key={key} className="flex items-center justify-between gap-2 px-3 py-2">
                <span>
                  {ATTRIBUTES[key].name}
                  {importance === 3 && (
                    <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold">
                      {t("card.idea.important", "Viktigt")}
                    </span>
                  )}
                </span>
                <ScoreValue value={ideaAverages[key] ?? null} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="categories-heading" className="flex flex-col gap-3">
        <EditableText
          as="h2"
          id="categories-heading"
          className="text-lg font-semibold"
          {...te("combined.categories", "Betyg")}
        />
        <ul className="flex flex-col gap-3">
          {/* With a requirement profile, leave out what nobody rated this player on. */}
          {summary.categories.filter((c) => !profile || c.average !== null).map((c) => {
            const category = categories.all.find((x) => x.id === c.categoryId)!;
            const subcategories = profile ? c.subcategories.filter((s) => s.average !== null) : c.subcategories;
            return (
              <li key={c.categoryId} className="card p-4">
                <ScoreRow
                  title={category.name}
                  summary={c}
                  nameOf={nameOf}
                  userId={userId}
                  flag={t("combined.disagreement", "Oeniga – diskutera")}
                  spreadLabel={anonymous ? spreadLabel : null}
                  heading
                />
                {subcategories.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
                    {subcategories.map((s) => (
                      <li key={s.subcategoryId}>
                        <ScoreRow
                          title={category.subcategories.find((x) => x.id === s.subcategoryId)!.name}
                          summary={s}
                          nameOf={nameOf}
                          userId={userId}
                          flag={t("combined.disagreement", "Oeniga – diskutera")}
                          spreadLabel={anonymous ? spreadLabel : null}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="comments-heading" className="flex flex-col gap-3">
        <EditableText
          as="h2"
          id="comments-heading"
          className="text-lg font-semibold"
          {...te("combined.comments", "Kommentarer")}
        />
        {comments.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {comments.map((a) => (
              <li key={a.id} className="card p-3">
                <p className="whitespace-pre-line">{a.comment}</p>
                {!anonymous && <p className="mt-1 text-sm text-muted">{nameOf(a.leader_id)}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <EditableText as="p" className="text-sm text-muted" {...te("combined.noComments", "Inga kommentarer.")} />
        )}
      </section>
    </>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="card p-3">
      <span className="block text-sm text-muted">{label}</span>
      {children}
    </div>
  );
}

/** A score with its colour; the number is always shown. */
function ScoreValue({ value, large = false }: { value: number | null; large?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      {value !== null && (
        <span
          aria-hidden="true"
          className="size-3 shrink-0 rounded-full"
          style={{ background: scaleColor(attributeT(value)) }}
        />
      )}
      <span className={large ? "text-2xl font-bold" : "font-semibold"}>{formatScore(value)}</span>
    </span>
  );
}

function ScoreRow({
  title,
  summary,
  nameOf,
  userId,
  flag,
  spreadLabel,
  heading = false,
}: {
  title: string;
  summary: ScoreSummary;
  nameOf: (leaderId: string) => string;
  userId: string;
  flag: string;
  /** Set in the anonymous leader view: the spread replaces the per-leader chips. */
  spreadLabel: string | null;
  heading?: boolean;
}) {
  // The leader's own score first, then the others in submission order.
  const chips: LeaderScore[] = [
    ...summary.perLeader.filter((p) => p.leaderId === userId),
    ...summary.perLeader.filter((p) => p.leaderId !== userId),
  ];
  const Title = heading ? "h3" : "p";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Title className={heading ? "font-semibold" : "text-sm font-medium"}>{title}</Title>
        <span className="flex items-center gap-2">
          {summary.disagreement && (
            <span className="rounded-full border border-scale-mid bg-scale-mid/20 px-2 py-0.5 text-xs font-semibold">
              {flag}
            </span>
          )}
          <ScoreValue value={summary.average} />
        </span>
      </div>
      {spreadLabel !== null
        ? chips.length > 1 && (
            <p className="text-sm text-muted">
              {spreadLabel
                .replace("{min}", formatChipScore(Math.min(...chips.map((p) => p.score))))
                .replace("{max}", formatChipScore(Math.max(...chips.map((p) => p.score))))}
            </p>
          )
        : chips.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {chips.map((p) => (
                <li
                  key={p.leaderId}
                  className={`rounded-full border px-2.5 py-0.5 text-sm ${
                    p.leaderId === userId
                      ? "border-primary bg-primary/10 font-semibold"
                      : "border-border bg-surface-muted"
                  }`}
                >
                  {nameOf(p.leaderId)}: {formatChipScore(p.score)}
                </li>
              ))}
            </ul>
          )}
    </div>
  );
}

/** A leader's score: whole numbers as they are, subcategory means with a decimal. */
function formatChipScore(score: number): string {
  return Number.isInteger(score) ? String(score) : formatScore(score);
}
