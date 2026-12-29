import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoLine, InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { ATTRIBUTES, POSITION_GROUP_LABELS, POSITION_GROUPS, type AttributeKey, type PositionGroup } from "@/lib/playing-idea/attributes";
import {
  assignmentState,
  isLate,
  isOpen,
  myOpenPart,
  PRIORITY_LABELS,
  shortDay,
  STATE_LABELS,
  suggestedAttributes,
  suggestedPriorities,
  type Assignment,
  type AssignmentKind,
  type PriorityLevel,
} from "@/lib/staff-tabs/assignments";
import {
  loadAssignmentRights,
  loadAssignments,
  loadNeeds,
  loadProfileOrDefault,
  loadScouted,
  loadScouts,
  loadSquad,
  requireStaffTab,
} from "@/lib/staff-tabs/data";
import { comingYears, defaultWanted, FOOT_LABELS, planCell } from "@/lib/staff-tabs/scouting";
import { AssignmentButtons } from "./assignment-buttons";
import { DistributeForm } from "./distribute-form";
import { NewAssignment } from "./new-assignment";
import { ScoutArea } from "./scout-area";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Uppdrag – ${APP_NAME}` };

export default function AssignmentsPage({ params }: PageProps<"/klubb/[clubId]/scouting/uppdrag">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Assignments params={params} />
    </Suspense>
  );
}

const LEVEL_CLASS: Record<PriorityLevel, string> = {
  urgent: "bg-scale-low/25 text-foreground",
  high: "bg-scale-mid/35 text-foreground",
  normal: "bg-surface-muted",
  watch: "bg-surface-muted text-muted",
};

const chip = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold";
const column = "card flex min-w-0 flex-col gap-1 p-4";
const quote = "rounded-lg bg-surface-muted px-3 py-2 text-sm";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="inline-grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-[10.5px] font-bold text-primary-ink"
    >
      {initials(name)}
    </span>
  );
}

async function Assignments({ params }: Pick<PageProps<"/klubb/[clubId]/scouting/uppdrag">, "params">) {
  const { clubId } = await params;
  return <AssignmentsKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function AssignmentsKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context?.access.scouting) notFound();
  const { supabase, team, userId } = context;
  const [assignments, rights, scouts, scouted, profile, squad, needs] = await Promise.all([
    loadAssignments(supabase, team.id),
    loadAssignmentRights(supabase, clubId, userId),
    loadScouts(supabase, clubId),
    loadScouted(supabase, team.id),
    loadProfileOrDefault(supabase, team.id),
    loadSquad(supabase, team.id, context.season?.id ?? null),
    loadNeeds(supabase, team.id),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const back = new Date();
  back.setDate(back.getDate() - 14);
  const twoWeeksAgo = back.toISOString().slice(0, 10);
  const isScout = scouts.some((s) => s.userId === userId);
  const headScout = scouts.find((s) => s.userId === rights.headScoutId) ?? null;

  // How each position stands in the first coming season (Kommande säsonger).
  const year = comingYears(context.season?.label ?? null)[0];
  const standing = POSITION_GROUPS.map((g) => {
    const cell = planCell(squad, g, year, needs.get(`${year}:${g}`) ?? defaultWanted(g, team.gameFormat), context.trackContracts);
    const candidates = scouted.filter((s) => s.group === g && s.status !== "closed").length;
    return { group: g, ...cell, missing: Math.max(0, cell.wanted - cell.left), candidates };
  });
  const standingOf = new Map(standing.map((s) => [s.group, s]));

  const priorityList = assignments.find((a) => a.kind === "priority" && isOpen(a)) ?? null;
  const byKind = (kind: AssignmentKind) => assignments.filter((a) => a.kind === kind && a.status !== "cancelled");
  const toDistribute = assignments.filter((a) => a.status === "new");
  const mine = assignments.filter((a) => myOpenPart(a, userId));
  const openCount = (id: string) => assignments.filter((a) => a.status === "active" && a.people.some((p) => p.userId === id && !p.doneAt)).length;
  const doneCount = (id: string) => assignments.filter((a) => a.people.some((p) => p.userId === id && p.doneAt)).length;

  const scoutChoices = scouts.map((s) => ({ userId: s.userId, name: s.name, area: s.area }));
  const boardPlayers = scouted
    .filter((s) => s.status !== "closed")
    .map((s) => ({ id: s.id, label: [s.fullName, POSITION_GROUP_LABELS[s.group], s.currentClub].filter(Boolean).join(" · ") }));

  function buttons(a: Assignment) {
    return (
      <AssignmentButtons
        clubId={clubId}
        id={a.id}
        kind={a.kind}
        canClose={rights.canDirect}
        canTake={isScout && a.receiver === "team" && a.status === "active" && !a.people.some((p) => p.userId === userId)}
        myPart={a.people.find((p) => p.userId === userId) ? (a.people.find((p) => p.userId === userId)!.doneAt ? "done" : "open") : null}
        status={a.status}
        proposeHref={a.kind === "profile" && isOpen(a) && isScout ? `/klubb/${clubId}/scouting?uppdrag=${a.id}` : null}
        reportHref={a.kind === "player" && a.player && isOpen(a) ? `/klubb/${clubId}/scouting/${a.player.id}?rapport=ny` : null}
      />
    );
  }

  function who(a: Assignment) {
    if (a.people.length === 0 && !a.dueOn) return null;
    return (
      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        {a.people.length > 0 && (
          <span className="flex flex-wrap items-center gap-1">
            {a.people.map((p) => (
              <span key={p.userId} className="inline-flex items-center gap-1" title={p.doneAt ? `${p.name}: klar` : p.name}>
                <Avatar name={p.name} />
                <span>{p.name}</span>
                {p.doneAt && <span className="text-xs font-semibold text-primary-ink">klar</span>}
              </span>
            ))}
          </span>
        )}
        {a.dueOn && (
          <span className={isLate(a, today) ? "font-semibold text-danger" : ""}>
            {a.people.length > 0 && "· "}
            {t("assign.due", "senast")} {shortDay(a.dueOn)}
          </span>
        )}
      </p>
    );
  }

  function progress(a: Assignment) {
    const parts = [
      a.kind === "profile" ? `${a.proposals} ${a.proposals === 1 ? "förslag" : "förslag"}` : null,
      `${a.reports.length} ${a.reports.length === 1 ? "rapport" : "rapporter"}`,
    ].filter(Boolean);
    const state = assignmentState(a);
    return (
      <span className="flex flex-wrap items-center gap-1">
        <span className={`${chip} ${state === "done" ? "bg-primary/15 text-primary-ink" : state === "working" ? "bg-scale-high/25" : "bg-surface-muted"}`}>
          {state === "toDistribute" && headScout ? `Hos ${headScout.name}` : STATE_LABELS[state]}
        </span>
        <span className={`${chip} bg-surface-muted`}>{parts.join(" · ")}</span>
      </span>
    );
  }

  function item(a: Assignment) {
    return (
      <li key={a.id} className="border-t border-border py-3 first:border-t-0 first:pt-1" data-testid="assignment" id={`uppdrag-${a.id}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {a.kind === "player" && a.player ? (
              <Link href={`/klubb/${clubId}/scouting/${a.player.id}`} className="font-semibold hover:underline">
                {a.player.name}
              </Link>
            ) : (
              <span className="font-semibold">{a.title}</span>
            )}
            {a.kind === "player" && a.player && (
              <span className="block text-sm text-muted">
                {[POSITION_GROUP_LABELS[a.player.group], a.player.club, a.player.birthYear].filter(Boolean).join(" · ")}
              </span>
            )}
          </div>
          <span className={`${chip} shrink-0 ${LEVEL_CLASS[a.priority]}`}>{PRIORITY_LABELS[a.priority]}</span>
        </div>
        {a.kind === "profile" && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {a.attributes.map((k) => (
              <span key={k} className={`${chip} bg-primary/12 text-primary-ink`}>
                {ATTRIBUTES[k].name}
              </span>
            ))}
            {a.foot && <span className={`${chip} bg-surface-muted`}>{FOOT_LABELS[a.foot]}</span>}
          </div>
        )}
        {a.where && (
          <p className="mt-1 text-sm text-muted">
            {t("assign.where", "Var:")} {a.where}
          </p>
        )}
        {a.note && <p className={`mt-1.5 ${quote}`}>”{a.note}”</p>}
        {a.delegateNote && (
          <p className="mt-1 text-sm text-muted">
            {t("assign.headSays", "Huvudscouten:")} {a.delegateNote}
          </p>
        )}
        {who(a)}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {progress(a)}
          {a.reports[0] && (
            <Link href={`/klubb/${clubId}/scouting/${a.reports[0].scoutedPlayerId}`} className="text-sm font-semibold text-primary-ink hover:underline">
              {t("assign.readReport", "Läs senaste rapporten ›")}
            </Link>
          )}
        </div>
        {buttons(a)}
      </li>
    );
  }

  function kindColumn(kind: "profile" | "player", title: string, empty: string) {
    const all = byKind(kind);
    // Done in the last two weeks stays in the list, so the sender sees what came back.
    const recent = (a: Assignment) => a.status === "done" && a.doneAt !== null && a.doneAt.slice(0, 10) >= twoWeeksAgo;
    const open = all.filter((a) => isOpen(a) || recent(a));
    const done = all.filter((a) => a.status === "done" && !recent(a));
    return (
      <section aria-labelledby={`col-${kind}`} className={column}>
        <h2 id={`col-${kind}`} className="flex items-center justify-between font-semibold">
          {title}
          <span className="text-sm font-normal text-muted">{all.filter(isOpen).length}</span>
        </h2>
        {open.length === 0 && <p className="text-sm text-muted">{empty}</p>}
        <ul>
          {open.map((a) => (
            item(a)
          ))}
        </ul>
        {done.length > 0 && (
          <details className="mt-auto border-t border-border pt-2 text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center text-muted">
              {t("assign.done", "Avslutade")} ({done.length})
            </summary>
            <ul>
              {done.map((a) => (
                item(a)
              ))}
            </ul>
          </details>
        )}
      </section>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <EditableText as="h1" className="text-2xl font-semibold" {...te("assign.title", "Uppdrag")} />
            <InfoTip label={t("common.aboutPage", "Om sidan")}>
              <EditableText
                as="p"
                {...te(
                  "assign.intro",
                  "Sportchefens direktiv till rekryteringsteamet: vad som är viktigast, vilken sorts spelare ni letar efter och vilka spelare som ska ses närmare. Huvudscouten fördelar dem vidare.",
                )}
              />
            </InfoTip>
          </div>
        </div>
        {rights.canDirect && (
          <NewAssignment
            clubId={clubId}
            headScout={headScout ? { name: headScout.name } : null}
            scouts={scoutChoices}
            boardPlayers={boardPlayers}
            suggestedPriorities={(priorityList?.priorities.length ? priorityList.priorities : suggestedPriorities(standing))}
            attributesByGroup={Object.fromEntries(POSITION_GROUPS.map((g) => [g, suggestedAttributes(profile[g])])) as Record<PositionGroup, AttributeKey[]>}
          />
        )}
      </div>

      {mine.length > 0 && (
        <section aria-labelledby="mine" className="card border-primary p-4" data-testid="my-assignments">
          <h2 id="mine" className="font-semibold">
            {t("assign.mine", "Dina uppdrag")} <span className="font-normal text-muted">{mine.length}</span>
          </h2>
          <ul className="mt-1 grid gap-x-6 md:grid-cols-2">
            {mine.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-t-0 md:[&:nth-child(2)]:border-t-0">
                <a href={`#uppdrag-${a.id}`} className="min-w-0 hover:underline">
                  <span className="font-medium">{a.kind === "player" && a.player ? a.player.name : a.title}</span>
                  <span className="block text-sm text-muted">
                    {[a.kind === "player" ? "Titta närmare på" : "Spelartyp", a.dueOn && `senast ${shortDay(a.dueOn)}`, a.delegateNote]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The head scout's desk. The senders distribute only while the club has no head scout. */}
      {(rights.isHeadScout || (rights.canLead && !headScout && toDistribute.length > 0)) && (
        <div className="grid items-stretch gap-3 lg:grid-cols-2">
          <section aria-labelledby="distribute" className={column} data-testid="to-distribute">
            <h2 id="distribute" className="flex items-center justify-between font-semibold">
              {t("assign.toDistribute", "Att fördela")}
              {toDistribute.length > 0 && <span className={`${chip} bg-scale-low/25`}>{toDistribute.length} {toDistribute.length === 1 ? "nytt" : "nya"}</span>}
            </h2>
            {toDistribute.length === 0 && <p className="text-sm text-muted">{t("assign.nothingToDistribute", "Inget väntar på att fördelas.")}</p>}
            <ul>
              {toDistribute.map((a) => (
                <li key={a.id} className="border-t border-border py-3 first:border-t-0 first:pt-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{a.kind === "player" && a.player ? a.player.name : a.title}</span>
                    <span className={`${chip} ${LEVEL_CLASS[a.priority]}`}>{PRIORITY_LABELS[a.priority]}</span>
                  </div>
                  <p className="text-sm text-muted">
                    {[a.kind === "player" ? "Titta närmare på" : "Spelartyp", `från ${a.createdByName}`, a.dueOn && `senast ${shortDay(a.dueOn)}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {a.note && <p className={`mt-1 ${quote}`}>”{a.note}”</p>}
                  <DistributeForm clubId={clubId} id={a.id} scouts={scoutChoices} me={userId} />
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="scouts" className={column} data-testid="scouts">
            <h2 id="scouts" className="font-semibold">
              {rights.isHeadScout ? t("assign.myScouts", "Mina scouter") : t("assign.scouts", "Scouterna")}
            </h2>
            {scouts.length === 0 && (
              <InfoLine
                className="text-sm text-muted"
                text={t("assign.noScouts.short", "Ingen har rollen Rekryteringsteam än.")}
                info={t("assign.noScouts.info", "Ge rollen under Inställningar › Roller.")}
              />
            )}
            <ul>
              {scouts.map((s) => (
                <li key={s.userId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border py-2.5 first:border-t-0">
                  <Avatar name={s.name} />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{s.name}</span>
                    {s.isHead && <span className="ml-1 text-xs text-muted">{t("assign.head", "huvudscout")}</span>}
                    <ScoutArea clubId={clubId} userId={s.userId} name={s.name} area={s.area} />
                  </span>
                  <span className="flex gap-1">
                    <span className={`${chip} bg-scale-high/25`}>{openCount(s.userId)} pågår</span>
                    <span className={`${chip} bg-primary/12 text-primary-ink`}>{doneCount(s.userId)} klara</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-2 text-xs text-muted">
              {t(
                "assign.areaHint",
                "Området är en kort text, till exempel en region, en serie eller en åldersgrupp. Det hjälper när uppdragen fördelas.",
              )}
            </p>
          </section>
        </div>
      )}

      {!headScout && rights.canDirect && (
        <div data-testid="no-head-scout">
          <InfoLine
            className="card p-3 text-sm text-muted"
            text={t("assign.noHeadScout.short", "Ingen huvudscout än.")}
            info={t(
              "assign.noHeadScout.info",
              "Huvudscout är ledaren för gruppen Rekrytering i Personal › Organisation. Tills dess går uppdragen till hela rekryteringsteamet eller till en viss scout.",
            )}
          />
        </div>
      )}

      <div className="grid items-stretch gap-3 lg:grid-cols-[1fr_1.25fr_1.25fr]">
        <section aria-labelledby="col-priority" className={column} data-testid="priorities">
          <h2 id="col-priority" className="font-semibold">
            {t("assign.priorities", "Prioriteringar")}
          </h2>
          {priorityList ? (
            <>
              <p className="text-sm text-muted">
                {t("assign.from", "Från")} {priorityList.createdByName} · {shortDay(priorityList.createdAt)}
              </p>
              <ol>
                {priorityList.priorities.map((p, i) => {
                  const s = standingOf.get(p.group);
                  return (
                    <li key={p.group} className="flex gap-3 border-t border-border py-2.5 first:border-t-0">
                      <span className="w-5 text-lg font-bold text-primary-ink">{i + 1}</span>
                      <span>
                        <span className="font-semibold">{POSITION_GROUP_LABELS[p.group]}</span>{" "}
                        <span className={`${chip} ${LEVEL_CLASS[p.level]}`}>{PRIORITY_LABELS[p.level]}</span>
                        {s && (
                          <span className="block text-sm text-muted">
                            {s.left} av {s.wanted} i truppen · {s.candidates === 0 ? "inga kandidater" : `${s.candidates} ${s.candidates === 1 ? "kandidat" : "kandidater"}`}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {priorityList.note && (
                <div className="mt-1">
                  <p className="text-sm text-muted">{t("assign.words", "Sportchefens ord till teamet")}</p>
                  <p className={`mt-1 ${quote}`}>{priorityList.note}</p>
                </div>
              )}
            </>
          ) : (
            rights.canDirect ? (
              <InfoLine
                className="text-sm text-muted"
                text={t("assign.noPrioritiesDirector.short", "Ingen prioritering än.")}
                info={t("assign.noPrioritiesDirector.info", "Välj Nytt uppdrag › Prioritering, så föreslås ordningen från Kommande säsonger.")}
              />
            ) : (
              <p className="text-sm text-muted">{t("assign.noPriorities", "Sportchefen har inte satt någon prioritering än.")}</p>
            )
          )}
          <p className="mt-auto pt-2 text-xs text-muted">
            {t("assign.prioritiesHint", "Behoven hämtas från Kommande säsonger, ordningen sätter sportchefen.")}
          </p>
        </section>
        {kindColumn("profile", t("assign.profiles", "Spelartyper vi letar efter"), t("assign.noProfiles", "Inga spelartyper just nu."))}
        {kindColumn("player", t("assign.players", "Titta närmare på"), t("assign.noPlayers", "Inga spelare att titta närmare på just nu."))}
      </div>
    </>
  );
}
