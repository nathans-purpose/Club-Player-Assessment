import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { loadPlayingIdea, loadStaff, loadStoredProfile } from "@/lib/playing-idea/data";
import { buildProfile } from "@/lib/playing-idea/profile";
import { canWritePart } from "@/lib/playing-idea/staff";
import { ProfileEditor } from "./profile-editor";

export const metadata: Metadata = { title: `Kravprofil – ${APP_NAME}` };

export default function ProfilePage({ params }: PageProps<"/klubb/[clubId]/spelide/kravprofil">) {
  return (
    <Suspense fallback={<p className="text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Profile params={params} />
    </Suspense>
  );
}

async function Profile({ params }: Pick<PageProps<"/klubb/[clubId]/spelide/kravprofil">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  if (!context.team) notFound();
  const [staff, idea, stored] = await Promise.all([
    loadStaff(context),
    loadPlayingIdea(context.supabase, context.team.id),
    loadStoredProfile(context.supabase, context.team.id),
  ]);
  const suggestion = buildProfile(idea.answers);
  const canEdit = context.role === "admin" || canWritePart(staff.me?.area, "game");

  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/spelide`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("idea.back", "← Spelidé")}
        </Link>
        <h1 className="text-2xl font-bold">{t("idea.profile.title", "Kravprofil per position")}</h1>
        <p className="mt-2 max-w-prose text-muted">
          {t(
            "idea.profile.intro",
            "Byggd från spelidén: rollerna på planen och hur ni spelar. Bara egenskaper markerade Viktigt eller Bra bedöms på positionen, så en mittback får inga frågor om dribbling. Ändra fritt.",
          )}
        </p>
      </div>
      <ProfileEditor
        clubId={clubId}
        stored={stored}
        suggestion={suggestion.profile}
        reasons={suggestion.reasons}
        canEdit={canEdit}
      />
    </>
  );
}
