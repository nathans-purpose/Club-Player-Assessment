import type { Metadata } from "next";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { requireClubMember } from "@/lib/assessment/data";
import { loadBoardAccess, loadBudget } from "@/lib/board/data";
import { budgetTotals } from "@/lib/board/model";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { findClashes } from "@/lib/playing-idea/clashes";
import { loadPlayingIdea, loadStaff, identityRoleSwitch, loadStoredProfile, myWritableParts } from "@/lib/playing-idea/data";
import { buildProfile } from "@/lib/playing-idea/profile";
import { canReadPart, PART_LABELS, PART_OWNERS, PART_SLUGS, type Part } from "@/lib/playing-idea/staff";
import { IdentityHeader } from "./header";
import { AnswerRows, BudgetSummary, ChosenList, EmptyPart, FormationPitch, IdeaTile, LevelBars, NoteLines, ProfileList } from "./overview";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Identitet – ${APP_NAME}` };

// Identitet's overview: what the club has chosen, part by part, on one screen.
// Everyone sees the parts they may read (the database leaves out the rest,
// hidden lines too); filling in happens under Din del, where each role only
// gets its own parts.
export default function PlayingIdeaPage({ params }: PageProps<"/klubb/[clubId]/spelide">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <PlayingIdea params={params} />
    </Suspense>
  );
}

/** Equal widths for the tiles of a row, whatever number of them the member may see. */
const SPAN: Record<number, string> = { 1: "lg:col-span-12", 2: "lg:col-span-6", 3: "lg:col-span-4", 4: "lg:col-span-3" };

async function PlayingIdea({ params }: Pick<PageProps<"/klubb/[clubId]/spelide">, "params">) {
  const { clubId } = await params;
  return <PlayingIdeaKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function PlayingIdeaKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireClubMember(clubId);
  const { supabase, club, team } = context;
  if (!team) {
    return <EditableText as="p" className="card p-4" {...te("settings.noTeam", "Klubben har inget lag ännu.")} />;
  }
  const thisYear = new Date().getUTCFullYear();
  const [staff, idea, stored, access] = await Promise.all([
    loadStaff(context),
    loadPlayingIdea(supabase, team.id),
    loadStoredProfile(supabase, team.id),
    loadBoardAccess(clubId),
  ]);
  // Only the board and the Ekonom get the budget (RLS and Ekonomi's own check).
  const budget = access.finance ? await loadBudget(supabase, clubId, thisYear) : null;
  const writable = myWritableParts(context, staff);
  const reads = (part: Part) => writable.includes(part) || canReadPart(staff.mine, part, staff.rules);
  const base = `/klubb/${clubId}/spelide`;
  const href = (part: Part) => `${base}/${PART_SLUGS[part]}`;
  const mine = (part: Part) => writable.includes(part);
  const notesOf = (part: Part) => idea.notes.filter((n) => n.part === part);
  const has = (part: Part) => Object.keys(idea.answers).some((k) => k.startsWith(`${part}.`)) || notesOf(part).length > 0;
  const clashes = findClashes(idea.answers);
  const tile = (part: Part) => ({ owner: PART_OWNERS[part], href: href(part), mine: mine(part) });

  const top: { key: string; node: React.ReactNode }[] = [];
  if (reads("club_line")) {
    top.push({
      key: "club_line",
      node: (
        <IdeaTile title={PART_LABELS.club_line} {...tile("club_line")}>
          {has("club_line") ? (
            <>
              <AnswerRows
                keys={["club_line.ambition", "club_line.age", "club_line.own_products", "club_line.style", "club_line.development"]}
                answers={idea.answers}
              />
              {notesOf("club_line").length > 0 && <NoteLines notes={notesOf("club_line")} max={2} />}
            </>
          ) : (
            <EmptyPart {...tile("club_line")} />
          )}
        </IdeaTile>
      ),
    });
  }
  // The board's goals, and beside them the club's budget from the Ekonomi page,
  // for those who keep it (the board and the Ekonom); nobody writes it twice.
  const goals = reads("goals");
  const money = budget && budget.lines.length > 0 ? budget : null;
  if (goals || budget) {
    top.push({
      key: "goals",
      node: (
        <IdeaTile
          title={goals && budget ? "Mål och ekonomi" : goals ? PART_LABELS.goals : "Ekonomi"}
          {...(goals ? tile("goals") : { owner: "Styrelsen", href: `/klubb/${clubId}/ekonomi`, mine: false })}
        >
          {goals && (
            <div className="flex flex-col gap-1">
              {budget && <h3 className="text-xs font-medium text-muted">{PART_LABELS.goals}</h3>}
              {notesOf("goals").length > 0 ? (
                <NoteLines notes={notesOf("goals")} max={budget ? 2 : 4} />
              ) : budget ? (
                <p className="text-sm text-muted">{mine("goals") ? "Inte ifyllt ännu." : "Inte ifyllt ännu. Styrelsen fyller i."}</p>
              ) : (
                <EmptyPart {...tile("goals")} />
              )}
            </div>
          )}
          {budget && (
            <BudgetSummary
              clubId={clubId}
              year={thisYear}
              totals={money ? budgetTotals(money.lines) : null}
              heading={goals}
            />
          )}
        </IdeaTile>
      ),
    });
  }
  if (reads("squad")) {
    top.push({
      key: "squad",
      node: (
        <IdeaTile title={PART_LABELS.squad} {...tile("squad")}>
          {has("squad") ? (
            <>
              <AnswerRows keys={["squad.age_profile", "squad.recruitment", "squad.homegrown", "squad.depth", "squad.size"]} answers={idea.answers} />
              {notesOf("squad").length > 0 && <NoteLines notes={notesOf("squad")} max={2} />}
            </>
          ) : (
            <EmptyPart {...tile("squad")} />
          )}
        </IdeaTile>
      ),
    });
  }
  if (reads("physical")) {
    top.push({
      key: "physical",
      node: (
        <IdeaTile title={PART_LABELS.physical} {...tile("physical")}>
          {has("physical") ? (
            <LevelBars
              keys={["physical.intensity", "physical.speed", "physical.endurance", "physical.strength", "physical.load"]}
              answers={idea.answers}
            />
          ) : (
            <EmptyPart {...tile("physical")} />
          )}
        </IdeaTile>
      ),
    });
  }

  const game = reads("game");
  const gameStarted = has("game");
  const profile = stored ?? buildProfile(idea.answers).profile;
  const editsProfile = context.role === "admin" || mine("game");

  return (
    <>
      <IdentityHeader kicker={[club.name, team.name].join(" · ")} showMine={writable.length > 0} roleSwitch={identityRoleSwitch(clubId, staff)} />

      {clashes.length > 0 && (
        <section
          aria-label={t("idea.clashes", "Att reda ut")}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-scale-mid bg-[color-mix(in_srgb,var(--scale-mid)_14%,var(--surface))] px-4 py-2 text-sm"
        >
          <strong>{t("idea.clashes", "Att reda ut")}</strong>
          {clashes.map((c) => (
            <span key={c.text}>{c.text}</span>
          ))}
        </section>
      )}

      {top.length > 0 && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {top.map((x) => (
            <div key={x.key} className={`flex ${SPAN[top.length]} [&>section]:flex-1`}>
              {x.node}
            </div>
          ))}
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
        {game && (
          <IdeaTile title={PART_LABELS.game} {...tile("game")} href={`${base}/spelet`} className="lg:col-span-7">
            {gameStarted ? (
              <FormationPitch answers={idea.answers}>
                <ChosenList
                  keys={["game.style", "game.block", "game.transition_attack", "game.set_piece_focus", "game.tempo", "game.line_height"]}
                  answers={idea.answers}
                />
              </FormationPitch>
            ) : (
              <EmptyPart owner={PART_OWNERS.game} href={`${base}/kom-igang`} mine={mine("game")} />
            )}
          </IdeaTile>
        )}
        <IdeaTile
          title={t("idea.profile.short", "Kravprofil")}
          owner={stored ? PART_OWNERS.game : "Förslag från identiteten"}
          href={`${base}/kravprofil`}
          mine={editsProfile}
          className={game ? "lg:col-span-5" : "lg:col-span-12"}
        >
          <ProfileList profile={profile} />
        </IdeaTile>
      </div>
    </>
  );
}
