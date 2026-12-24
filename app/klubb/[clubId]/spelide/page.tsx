import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { findClashes } from "@/lib/playing-idea/clashes";
import { authorName, loadPlayingIdea, loadStaff } from "@/lib/playing-idea/data";
import { effectiveValue, optionLabel, partProgress, sectionsOf } from "@/lib/playing-idea/questions";
import { canReadPart, canWritePart, PART_LABELS, PART_SLUGS, PARTS, type Part } from "@/lib/playing-idea/staff";
import { RoleBanner } from "./role-banner";
import { buttonPrimary, card, tag } from "./ui";

export const metadata: Metadata = { title: `Identitet – ${APP_NAME}` };

// Identitet: what the club is looking for, as a whole and on every position.
// Each role fills in its own part; each member sees what the club's matrix and
// the authors allow.
export default function PlayingIdeaPage({ params }: PageProps<"/klubb/[clubId]/spelide">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <PlayingIdea params={params} />
    </Suspense>
  );
}

const PART_INTROS: Record<Part, string> = {
  club_line: "Det klubben står för: ambition, ålder, egna produkter.",
  goals: "Klubbens mål, i egna ord.",
  finance: "Budget och ekonomi.",
  squad: "Vilken trupp som byggs: ålder, bredd, egna eller värvade.",
  game: "Hur laget spelar: med och utan boll, omställningar, fasta situationer, formation och roller.",
  physical: "Vad identiteten kräver av kroppen.",
};

async function PlayingIdea({ params }: Pick<PageProps<"/klubb/[clubId]/spelide">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  const { supabase, club, team } = context;
  if (!team) {
    return <EditableText as="p" className={card} {...te("settings.noTeam", "Klubben har inget lag ännu.")} />;
  }
  const [staff, idea] = await Promise.all([loadStaff(context), loadPlayingIdea(supabase, team.id)]);
  const me = staff.me;
  const base = `/klubb/${clubId}/spelide`;
  const visibleParts = PARTS.filter((p) => canReadPart(me, p, staff.rules));
  const clashes = findClashes(idea.answers);
  const gameStarted = Object.keys(idea.answers).some((k) => k.startsWith("game."));

  return (
    <>
      <div>
        <p className="text-sm text-muted">{[club.name, team.name].join(" · ")}</p>
        <EditableText as="h1" className="mt-1 text-2xl font-bold" {...te("idea.title", "Identitet")} />
        <EditableText
          as="p"
          className="mt-2 max-w-prose text-muted"
          {...te(
            "idea.intro",
            "Vad letar ni efter? Beskriv laget ni vill ha, så vet appen vad som är viktigt på varje position. Var och en fyller i sin egen del.",
          )}
        />
      </div>

      <RoleBanner staff={staff} clubId={clubId} isAdmin={context.role === "admin"} />

      {!gameStarted && canWritePart(me?.area, "game") && (
        <section className={`${card} border-2 border-primary`}>
          <h2 className="text-lg font-semibold">{t("idea.start.title", "Börja med identiteten")}</h2>
          <p className="mt-1 max-w-prose text-muted">
            {t(
              "idea.start.body",
              "Det första ni gör. Välj om ni vill gå steg för steg, utgå från en spelstil eller skriva och prata fritt.",
            )}
          </p>
          <Link href={`${base}/kom-igang`} className={`${buttonPrimary} mt-3`}>
            {t("idea.start.cta", "Kom igång")}
          </Link>
        </section>
      )}

      {clashes.length > 0 && (
        <section className="rounded-xl border border-scale-mid bg-[color-mix(in_srgb,var(--scale-mid)_18%,var(--surface))] p-4">
          <h2 className="font-semibold">{t("idea.clashes", "Att reda ut")}</h2>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
            {clashes.map((c) => (
              <li key={c.text}>{c.text}</li>
            ))}
          </ul>
        </section>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {visibleParts.map((part) => {
          const progress = partProgress(part, idea.answers);
          const notes = idea.notes.filter((n) => n.part === part);
          const authors = [
            ...new Set([
              ...Object.entries(idea.meta)
                .filter(([k]) => k.startsWith(`${part}.`))
                .map(([, m]) => m.authorId),
              ...notes.map((n) => n.authorId),
            ]),
          ];
          const summary = sectionsOf(part)
            .map((s) => optionLabel(s.basic.key, effectiveValue(s.basic, idea.answers)))
            .filter(Boolean);
          const started = progress.answered > 0 || notes.length > 0;
          return (
            <li key={part}>
              <Link
                href={`${base}/${PART_SLUGS[part]}`}
                className={`${card} flex h-full min-h-11 flex-col gap-1 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{t(`idea.part.${part}`, PART_LABELS[part])}</span>
                  <span className={tag}>
                    {started ? t("idea.status.started", "Påbörjad") : t("idea.status.empty", "Inte ifylld")}
                  </span>
                </span>
                <span className="text-sm text-muted">{PART_INTROS[part]}</span>
                {summary.length > 0 && <span className="text-sm">{summary.join(" · ")}</span>}
                {progress.total > 0 && progress.answered > 0 && (
                  <span className="text-sm text-muted">
                    {t("idea.status.count", "{answered} av {total} svar, {changed} ändrade för hand")
                      .replace("{answered}", String(progress.answered))
                      .replace("{total}", String(progress.total))
                      .replace("{changed}", String(progress.changed))}
                  </span>
                )}
                {notes.length > 0 && (
                  <span className="text-sm text-muted">
                    {t("idea.status.notes", "{n} egna rader").replace("{n}", String(notes.length))}
                  </span>
                )}
                {authors.length > 0 && (
                  <span className="text-sm text-muted">
                    {t("idea.status.by", "Ifyllt av {names}").replace(
                      "{names}",
                      authors.map((id) => authorName(staff, id)).join(", "),
                    )}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
        <li>
          <Link
            href={`${base}/kravprofil`}
            className={`${card} flex h-full min-h-11 flex-col gap-1 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink`}
          >
            <span className="font-semibold">{t("idea.profile.title", "Kravprofil per position")}</span>
            <span className="text-sm text-muted">
              {t(
                "idea.profile.teaser",
                "Byggs från identiteten: vilka egenskaper som är viktiga på varje position. Det är dem spelarna bedöms på.",
              )}
            </span>
          </Link>
        </li>
      </ul>
    </>
  );
}
