import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { authorName, loadPlayingIdea, loadStaff } from "@/lib/playing-idea/data";
import { NOTE_PARTS, NOTE_PROMPTS, sectionsOf } from "@/lib/playing-idea/questions";
import { canReadPart, canWritePart, maxLevelChoices, PART_LABELS, partFromSlug } from "@/lib/playing-idea/staff";
import { NotesEditor } from "../notes-editor";
import { RoleBanner } from "../role-banner";
import { SectionsEditor } from "../sections-editor";
import { buttonPrimary, buttonSecondary } from "../ui";

export const metadata: Metadata = { title: `Spelidé – ${APP_NAME}` };

export default function PartPage({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/[part]">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <PartEditor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PartEditor({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/[part]">) {
  const { clubId, part: slug } = await params;
  const { next } = await searchParams;
  // Only Kom igång's own next step, never an outside address.
  const onboardingNext = typeof next === "string" && next.startsWith(`/kom-igang/${clubId}/`) ? next : null;
  const part = partFromSlug(slug);
  if (!part) notFound();
  const context = await requireClubMember(clubId);
  const { supabase, team } = context;
  if (!team) notFound();
  const [staff, idea] = await Promise.all([loadStaff(context), loadPlayingIdea(supabase, team.id)]);
  const me = staff.me;
  // A part the member may not read does not exist for them.
  if (!canReadPart(me, part, staff.rules)) notFound();

  const canWrite = canWritePart(me?.area, part);
  const levels = me && staff.mayRestrict[part] ? maxLevelChoices(me.level) : [null];
  const sections = sectionsOf(part);
  const base = `/klubb/${clubId}/spelide`;
  const authors = Object.fromEntries(Object.entries(idea.meta).map(([k, m]) => [k, authorName(staff, m.authorId)]));

  return (
    <>
      <div>
        <Link href={base} className="inline-flex min-h-11 items-center text-sm underline">
          {t("idea.back", "← Spelidé")}
        </Link>
        <h1 className="text-2xl font-bold">{t(`idea.part.${part}`, PART_LABELS[part])}</h1>
      </div>
      <RoleBanner staff={staff} clubId={clubId} isAdmin={context.role === "admin"} />

      {sections.length > 0 && (
        <SectionsEditor
          clubId={clubId}
          sections={sections.map((s) => s.key)}
          answers={idea.answers}
          maxLevels={Object.fromEntries(Object.entries(idea.meta).map(([k, m]) => [k, m.maxLevel]))}
          authors={authors}
          area={me?.area ?? null}
          levels={levels}
        />
      )}

      {part === "game" && (
        <Link href={`${base}/planen`} className={`${buttonSecondary} self-start`}>
          {t("idea.pitch.link", "Formation och roller på planen →")}
        </Link>
      )}

      {onboardingNext && (
        <Link href={onboardingNext} className={`${buttonPrimary} self-start`}>
          {t("idea.onboarding.continue", "Fortsätt Kom igång: lägg till spelare →")}
        </Link>
      )}

      {NOTE_PARTS.includes(part) && (
        <NotesEditor
          clubId={clubId}
          part={part}
          notes={idea.notes
            .filter((n) => n.part === part)
            .map((n) => ({ ...n, author: authorName(staff, n.authorId), mine: n.authorId === context.userId }))}
          canWrite={canWrite}
          levels={levels}
          prompt={NOTE_PROMPTS[part] ?? ""}
          title={sections.length > 0 ? t("idea.notes.more", "Med egna ord") : t("idea.notes.title", "Rader")}
        />
      )}
    </>
  );
}
