import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { authorName, loadPlayingIdea, loadStaff, myWritableParts } from "@/lib/playing-idea/data";
import { NOTE_PARTS, NOTE_PROMPTS, sectionsOf } from "@/lib/playing-idea/questions";
import { canReadPart, maxLevelChoices, ownParts, topLevel, PART_LABELS, PART_OWNERS, PART_SLUGS, partFromSlug } from "@/lib/playing-idea/staff";
import { FlowBack, FlowTrail, flowSteps, onboardingNextFrom } from "../flow";
import { FlowFooter } from "../flow-footer";
import { NotesEditor } from "../notes-editor";
import { RoleBanner } from "../role-banner";
import { SectionsEditor } from "../sections-editor";

export const metadata: Metadata = { title: `Identitet – ${APP_NAME}` };

export default function PartPage({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/[part]">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <PartEditor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PartEditor({ params, searchParams }: PageProps<"/klubb/[clubId]/spelide/[part]">) {
  const { clubId, part: slug } = await params;
  const { next } = await searchParams;
  const onboardingNext = onboardingNextFrom(clubId, next);
  // The budget has its own page now; old links to Identitet's finance part go there.
  if (slug === PART_SLUGS.finance) redirect(`/klubb/${clubId}/ekonomi`);
  const part = partFromSlug(slug);
  if (!part) notFound();
  const context = await requireClubMember(clubId);
  const { supabase, team } = context;
  if (!team) notFound();
  const [staff, idea] = await Promise.all([loadStaff(context), loadPlayingIdea(supabase, team.id)]);

  const writable = myWritableParts(context, staff);
  const canWrite = writable.includes(part);
  // A part the member may not read does not exist for them.
  if (!canWrite && !canReadPart(staff.mine, part, staff.rules)) notFound();
  // "Spara och fortsätt" follows only the role's own parts; a part filled in as a stand-in only closes.
  const steps = flowSteps(ownParts(staff.acting), Boolean(onboardingNext));
  const step = part === "game" ? "spelet" : PART_SLUGS[part];
  const level = topLevel(staff.acting);
  const levels = level && staff.mayRestrict[part] ? maxLevelChoices(level) : [null];
  const sections = sectionsOf(part);
  const authors = Object.fromEntries(Object.entries(idea.meta).map(([k, m]) => [k, authorName(staff, m.authorId)]));

  return (
    <>
      <div>
        <FlowBack clubId={clubId} onboardingNext={onboardingNext} />
        <h1 className="text-2xl font-bold">{t(`idea.part.${part}`, PART_LABELS[part])}</h1>
      </div>
      <FlowTrail clubId={clubId} steps={steps} current={step} onboardingNext={onboardingNext} />
      <RoleBanner staff={staff} clubId={clubId} isAdmin={context.role === "admin"} part={part} canWrite={canWrite} owner={PART_OWNERS[part]} />

      {sections.length > 0 && (
        <SectionsEditor
          clubId={clubId}
          sections={sections.map((s) => s.key)}
          answers={idea.answers}
          maxLevels={Object.fromEntries(Object.entries(idea.meta).map(([k, m]) => [k, m.maxLevel]))}
          authors={authors}
          canWrite={canWrite}
          levels={levels}
        />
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

      <FlowFooter clubId={clubId} steps={steps} current={canWrite ? step : ""} onboardingNext={onboardingNext} />
    </>
  );
}
