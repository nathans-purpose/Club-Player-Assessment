import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadAssessmentSetup, loadPlayers, requireClubMember } from "@/lib/assessment/data";
import { allAttributesList, shownMode } from "@/lib/assessment/mode";
import { canEditAssessment } from "@/lib/assessment/setup";
import { APP_NAME } from "@/lib/config";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { t, te } from "@/lib/i18n";
import { loadPlayingIdea, loadStoredProfile } from "@/lib/playing-idea/data";
import { buildProfile } from "@/lib/playing-idea/profile";
import { MAX_CATEGORIES, MAX_SUBCATEGORIES, RATINGS_WARNING_ABOVE } from "@/lib/settings/categories";
import { loadEditableCategories } from "@/lib/settings/data";
import { ProfileEditor } from "../../spelide/kravprofil/profile-editor";
import { CategoriesEditor } from "./categories-editor";
import { ListEditor } from "./list-editor";
import { ModeChooser } from "./mode-chooser";

export const metadata: Metadata = { title: `Bedömning – ${APP_NAME}` };

// Bedömning (TJ 2026-12-27): how the team's players are assessed, per position
// (the requirement profile, also under Identitet › Kravprofil) or the same
// list for everyone (the team's categories), and what is on it. The head coach
// and the sporting director change it; admins see it.
export default function AssessmentPage({ params }: PageProps<"/klubb/[clubId]/installningar/bedomning">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Assessment params={params} />
    </Suspense>
  );
}

async function Assessment({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/bedomning">, "params">) {
  const { clubId } = await params;
  const context = await requireClubMember(clubId);
  const { supabase, club, team } = context;
  const canEdit = await canEditAssessment(context);
  if (!canEdit && context.role !== "admin") notFound();

  const header = (
    <div>
      {context.role === "admin" && (
        <Link href={`/klubb/${clubId}/installningar`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("settings.back", "← Inställningar")}
        </Link>
      )}
      <p className="text-sm text-muted">{[club.name, team?.name].filter(Boolean).join(" · ")}</p>
      <div className="mt-1 flex items-center gap-2">
        <EditableText as="h1" className="text-2xl font-bold" {...te("settings.assessment", "Bedömning")} />
        <InfoTip label={t("common.aboutPage", "Om sidan")}>
          <EditableText
            as="p"
            {...te(
              "settings.assessment.intro",
              "Välj hur ledarna betygsätter spelarna. Per position: varje position bedöms på sina egna egenskaper (samma som Kravprofil i Identitet), och det du lägger under Gemensamt för alla utespelare bedöms på alla utom målvakterna. Alla punkter: alla spelare bedöms på alla 30 punkter, målvaktspunkterna bara för målvakter. Egen lista: ni väljer själva vilka punkter alla bedöms på. Huvudtränaren och sportchefen ändrar. Betyg som redan är satta finns kvar när ni byter.",
            )}
          />
        </InfoTip>
      </div>
    </div>
  );

  if (!team) {
    return (
      <>
        {header}
        <EditableText as="p" className="card p-4" {...te("settings.noTeam", "Klubben har inget lag ännu.")} />
      </>
    );
  }

  const [setup, stored, idea, categories, players] = await Promise.all([
    loadAssessmentSetup(supabase, team.id),
    loadStoredProfile(supabase, team.id),
    loadPlayingIdea(supabase, team.id),
    loadEditableCategories(supabase, team.id),
    loadPlayers(supabase, team.id),
  ]);
  const current = shownMode(setup.mode, stored);
  const suggestion = buildProfile(idea.answers);

  return (
    <>
      {header}
      <ModeChooser clubId={clubId} current={current} canEdit={canEdit} />
      {!canEdit && (
        <p className="text-sm text-muted">
          {t("settings.assessment.readOnly", "Bara huvudtränaren och sportchefen ändrar bedömningen.")}
        </p>
      )}
      {current === "position" ? (
        <ProfileEditor
          clubId={clubId}
          stored={stored}
          suggestion={suggestion.profile}
          reasons={suggestion.reasons}
          canEdit={canEdit}
        />
      ) : current === "all" ? (
        <ListEditor key="all" clubId={clubId} initial={allAttributesList()} canEdit={false} />
      ) : current === "custom" ? (
        <ListEditor key="custom" clubId={clubId} initial={setup.list} canEdit={canEdit} />
      ) : (
        // Nothing chosen yet: the team's categories are still what the card asks.
        <section aria-labelledby="categories-heading" className="flex flex-col gap-3">
          <h2 id="categories-heading" className="text-lg font-semibold">
            {t("settings.assessment.categories", "Nuvarande kategorier")}
          </h2>
          {canEdit ? (
            <CategoriesEditor
              clubId={clubId}
              initialActive={categories.active}
              initialRemoved={categories.removed}
              playerCount={players.length}
              copy={categoriesCopy()}
            />
          ) : (
            <ul className="card flex flex-col divide-y divide-border p-4">
              {categories.active.map((c) => (
                <li key={c.id ?? c.name} className="py-2">
                  <span className="font-medium">{c.name}</span>
                  {c.subcategories.length > 0 && (
                    <span className="text-sm text-muted"> · {c.subcategories.map((sub) => sub.name).join(", ")}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

function categoriesCopy() {
  return {
    listLabel: t("settings.categories.list", "Kategorier"),
    name: t("settings.categories.name", "Namn"),
    question: t("settings.categories.question", "Fråga till ledarna"),
    questionHint: t("settings.categories.questionHint", "Visas under kategorin i formuläret."),
    moveUp: t("settings.categories.moveUp", "Flytta upp {name}"),
    moveDown: t("settings.categories.moveDown", "Flytta ned {name}"),
    remove: t("settings.categories.remove", "Ta bort"),
    removeLabel: t("settings.categories.removeLabel", "Ta bort {name}"),
    removed: t("settings.categories.removedToast", "{name} tas bort när du sparar."),
    undo: t("common.undo", "Ångra"),
    deepen: t("settings.categories.deepen", "Fördjupa"),
    deepenHint: t("settings.categories.deepenHint", "Betygsätt kategorin i flera delar."),
    subcategories: t("settings.categories.subcategories", "Underkategorier i {name}"),
    subcategoryName: t("settings.categories.subcategoryName", "Underkategori {n}"),
    addSubcategory: t("settings.categories.addSubcategory", "+ Lägg till underkategori"),
    removeSubcategory: t("settings.categories.removeSubcategory", "Ta bort underkategori {n}"),
    addCategory: t("settings.categories.add", "+ Lägg till kategori"),
    newCategory: t("settings.categories.new", "Ny kategori"),
    maxCategories: t("settings.categories.max", "Högst {n} kategorier.").replace("{n}", String(MAX_CATEGORIES)),
    maxSubcategories: String(MAX_SUBCATEGORIES),
    summaryTitle: t("settings.categories.summary", "Så mycket blir det"),
    summaryRatings: t("settings.categories.summaryRatings", "{n} betyg per spelare"),
    summaryMinutes: t(
      "settings.categories.summaryMinutes",
      "Ungefär {perPlayer} min per spelare, {squad} min för hela truppen ({players} spelare) per ledare.",
    ),
    summaryMinutesNoPlayers: t(
      "settings.categories.summaryMinutesNoPlayers",
      "Ungefär {perPlayer} min per spelare och ledare.",
    ),
    summaryWarning: t(
      "settings.categories.summaryWarning",
      "Mer än {n} betyg per spelare gör bedömningen lång, och då slarvar ledarna. Fundera på att slå ihop eller ta bort något.",
    ).replace("{n}", String(RATINGS_WARNING_ABOVE)),
    removedTitle: t("settings.categories.removedTitle", "Borttagna kategorier"),
    removedHint: t(
      "settings.categories.removedHint",
      "Borttagna kategorier syns inte i nya bedömningar eller i översikten, men betyg som redan har getts sparas.",
    ),
    restore: t("settings.categories.restore", "Återställ"),
    restoreLabel: t("settings.categories.restoreLabel", "Återställ {name}"),
    historyNote: t(
      "settings.categories.historyNote",
      "Inget betyg raderas. Ändrar du en kategori mitt i säsongen behåller de betyg som redan har getts sitt värde.",
    ),
    save: t("common.saveChanges", "Spara ändringar"),
    saving: t("common.saving", "Sparar …"),
    saved: t("common.saved", "Sparat"),
    unsaved: t("common.unsaved", "Osparade ändringar"),
    untitled: t("settings.categories.untitled", "kategorin"),
  };
}

export type CategoriesCopy = ReturnType<typeof categoriesCopy>;
