import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadBoardYear, loadDecisions, loadMeetings, loadMemberNames, requireBoard } from "@/lib/board/data";
import { decisionCounts, type DecisionFilter, FILTER_LABELS, FILTERS, filterDecisions, isLate, shortDate } from "@/lib/board/model";
import { boardYearLabel } from "@/lib/board/year";
import { InfoLine } from "@/components/info-tip";
import { t } from "@/lib/i18n";
import { deleteDecision } from "../actions";
import { DecisionForm, LinkTo, StatusButtons } from "../decision-parts";
import { buttonPrimary, Initials, LockPill } from "../ui";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Beslut – Styrelse – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/styrelse/beslut">;

const FILTER_SLUGS: Record<string, DecisionFilter> = { oppna: "open", mina: "mine", forsenade: "late", klara: "done" };
const SLUG_OF: Record<DecisionFilter, string> = { open: "oppna", mine: "mina", late: "forsenade", done: "klara" };

// Beslut: every decision with who does it, by when and how far it has come.
export default function DecisionsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Decisions params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Decisions({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <DecisionsKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function DecisionsKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { supabase, access: boardAccess, userId } = await requireBoard(clubId);
  const year = await loadBoardYear(clubId);
  const label = (y: number) => boardYearLabel(y, year.startMonth);
  // An earlier year is read, not changed: its open decisions followed into the next year.
  const access = { ...boardAccess, board: boardAccess.board && !year.past };
  const today = new Date().toISOString().slice(0, 10);
  const [decisions, meetings, people] = await Promise.all([
    loadDecisions(supabase, clubId, { year: year.viewed, past: year.past }),
    loadMeetings(supabase, clubId),
    loadMemberNames(supabase, clubId),
  ]);
  // An earlier year shows everything it held at first: done, dropped and what followed along.
  const showAll = query.visa === "alla" || (year.past && !query.visa);
  const filter = FILTER_SLUGS[String(query.visa ?? "")] ?? "open";
  const counts = decisionCounts(decisions, userId, today);
  const shown = showAll
    ? [...decisions].sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || a.createdAt.localeCompare(b.createdAt))
    : filterDecisions(decisions, filter, userId, today);
  const meetingOf = new Map(meetings.map((m) => [m.id, m]));
  const nameOf = new Map(people.map((p) => [p.userId, p.name]));
  const base = `/klubb/${clubId}/styrelse/beslut`;
  const here = `${base}?visa=${SLUG_OF[filter]}`;
  const editing = access.board ? decisions.find((d) => d.id === query.andra) : undefined;
  const creating = access.board && query.nytt === "1";
  const carried = decisions.filter((d) => d.carriedFrom !== null && d.carriedFrom < d.year && d.year === year.viewed).length;
  const movedOn = year.past ? decisions.filter((d) => d.year > year.viewed).length : 0;
  const total = counts.done + counts.inProgress + counts.notStarted + counts.late;
  const segments = [
    { n: counts.done, color: "var(--scale-high)", label: t("board.decisions.doneYear", "Klara") },
    { n: counts.inProgress, color: "var(--scale-mid)", label: t("board.status.inProgress", "Pågår") },
    { n: counts.notStarted, color: "var(--border)", label: t("board.status.notStarted", "Ej påbörjade") },
    { n: counts.late, color: "var(--scale-low)", label: t("board.status.late", "Försenade") },
  ];

  return (
    <>
      <div className="grid grid-cols-3 gap-3 sm:gap-4 xl:grid-cols-[1fr_1fr_1fr_2fr]">
        <Kpi value={counts.open} label={t("board.decisions.open", "öppna beslut")} />
        {year.past ? (
          <Kpi value={movedOn} label={t("board.decisions.movedOn", "följde med till {year}").replace("{year}", label(year.viewed + 1))} />
        ) : carried > 0 ? (
          <Kpi value={carried} label={t("board.decisions.carried", "följde med från {year}").replace("{year}", label(year.viewed - 1))} />
        ) : (
          <Kpi value={counts.late} label={t("board.decisions.late", "försenade")} danger={counts.late > 0} />
        )}
        <Kpi value={counts.done} label={t("board.decisions.doneIn", "klara {year}").replace("{year}", label(year.viewed))} />
        <div className="card p-5 col-span-3 xl:col-span-1">
          <p className="text-xs text-muted">{t("board.decisions.allYear", "Alla beslut {year}").replace("{year}", label(year.viewed))}</p>
          <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
            {total > 0 && segments.filter((s) => s.n > 0).map((s) => <div key={s.label} style={{ flex: s.n, background: s.color }} />)}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {segments.map((s) => (
              <li key={s.label} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                {s.label} <span className="num">{s.n}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section aria-label={t("board.decisions.list", "Beslut")} className="card flex-1 p-5 pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <nav aria-label={t("board.decisions.filter", "Visa")} className="flex flex-wrap gap-2">
            {year.past && (
              <Link
                href={`${base}?visa=alla`}
                aria-current={showAll ? "page" : undefined}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm ${
                  showAll ? "border-primary bg-primary font-semibold text-on-primary" : "border-border bg-surface hover:bg-surface-muted"
                }`}
              >
                {t("board.decisions.all", "Alla")} <span className="num opacity-75">{decisions.length}</span>
              </Link>
            )}
            {FILTERS.map((f) => (
              <Link
                key={f}
                href={`${base}?visa=${SLUG_OF[f]}`}
                aria-current={!showAll && f === filter ? "page" : undefined}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm ${
                  !showAll && f === filter ? "border-primary bg-primary font-semibold text-on-primary" : "border-border bg-surface hover:bg-surface-muted"
                }`}
              >
                {FILTER_LABELS[f]} <span className="num opacity-75">{counts[f]}</span>
              </Link>
            ))}
          </nav>
          {access.board && !creating && (
            <Link href={`${here}&nytt=1`} className={buttonPrimary}>
              + {t("board.decisions.new", "Nytt beslut")}
            </Link>
          )}
        </div>

        {(creating || editing) && (
          <div className="mb-4 rounded-xl border border-border bg-surface p-4">
            <DecisionForm clubId={clubId} people={people} decision={editing} back={here} cancel={here} />
          </div>
        )}

        {shown.length === 0 ? (
          decisions.length === 0 ? (
            <InfoLine
              className="justify-center py-6 text-sm text-muted"
              text={t("board.decisions.empty.short", "Inga beslut ännu.")}
              info={t("board.decisions.empty.info", "Besluten som tas på ett möte hamnar här, med ansvarig och datum.")}
            />
          ) : (
            <p className="py-6 text-center text-sm text-muted">{t("board.decisions.emptyFilter", "Inga beslut här just nu.")}</p>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="px-2.5 pb-2 font-medium">{t("board.decision", "Beslut")}</th>
                  <th scope="col" className="hidden px-2.5 pb-2 font-medium sm:table-cell">{t("board.decision.owner", "Ansvarig")}</th>
                  <th scope="col" className="hidden px-2.5 pb-2 font-medium sm:table-cell">{t("board.decision.due", "Senast")}</th>
                  <th scope="col" className="hidden px-2.5 pb-2 font-medium sm:table-cell">{t("board.status", "Status")}</th>
                  {access.board && <th scope="col" className="px-2.5 pb-2"><span className="sr-only">{t("board.edit", "Ändra")}</span></th>}
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => {
                  const meeting = d.meetingId ? meetingOf.get(d.meetingId) : null;
                  const owner = d.ownerId ? nameOf.get(d.ownerId) : null;
                  const late = !year.past && isLate(d, today);
                  const when =
                    d.status === "done" && d.doneOn
                      ? `${t("board.decisions.doneOn", "klart")} ${shortDate(d.doneOn, today)}`
                      : d.dueOn
                        ? shortDate(d.dueOn, today)
                        : "–";
                  return (
                    <tr key={d.id} className="border-t border-border align-middle">
                      <td className="px-2.5 py-3">
                        <span>{d.text}</span>
                        {!year.past && d.carriedFrom !== null && d.carriedFrom < d.year && (
                          <YearTag>{t("board.decisions.from", "från {year}").replace("{year}", label(d.carriedFrom))}</YearTag>
                        )}
                        {year.past && d.year > year.viewed && (
                          <YearTag>{t("board.decisions.to", "följde med till {year}").replace("{year}", label(d.year))}</YearTag>
                        )}
                        {d.dropped && <YearTag>{t("board.decisions.dropped", "lades ner vid årsskiftet")}</YearTag>}
                        {d.boardOnly && (
                          <span className="ml-2">
                            <LockPill>{t("board.boardOnly", "Bara styrelsen")}</LockPill>
                          </span>
                        )}
                        <span className="mt-0.5 block text-xs text-muted">
                          {meeting ? (
                            <Link
                              href={`/klubb/${clubId}/styrelse?mote=${meeting.id}`}
                              className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 font-semibold text-foreground/80 hover:underline"
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                                <rect x="4" y="5" width="16" height="15" rx="2" />
                                <path d="M8 3v4M16 3v4M4 10h16" />
                              </svg>
                              {t("board.decisions.fromMeeting", "Från")} {meeting.title} {shortDate(meeting.heldOn, today)}
                            </Link>
                          ) : (
                            t("board.decisions.noMeeting", "Utanför möte")
                          )}
                          {d.linkedTo && <LinkTo clubId={clubId} link={d.linkedTo} />}
                        </span>
                        {/* On a phone the owner and date sit under the decision instead of in columns. */}
                        <span className="mt-0.5 block text-xs text-muted sm:hidden">
                          {owner ?? "–"} · <span className={`num ${late ? "text-danger" : ""}`}>{when}</span>
                        </span>
                        <span className="mt-2 block sm:hidden">
                          <StatusButtons clubId={clubId} decision={d} canChange={!year.past && (access.board || d.ownerId === userId)} today={today} />
                        </span>
                      </td>
                      <td className="hidden px-2.5 py-3 whitespace-nowrap sm:table-cell">
                        {owner ? (
                          <span className="inline-flex items-center">
                            <Initials name={owner} />
                            {owner}
                          </span>
                        ) : (
                          <span className="text-muted">–</span>
                        )}
                      </td>
                      <td className={`num hidden px-2.5 py-3 whitespace-nowrap sm:table-cell ${late ? "text-danger" : ""}`}>{when}</td>
                      <td className="hidden px-2.5 py-3 sm:table-cell">
                        <StatusButtons clubId={clubId} decision={d} canChange={!year.past && (access.board || d.ownerId === userId)} today={today} />
                      </td>
                      {access.board && (
                        <td className="px-2.5 py-3 text-right whitespace-nowrap">
                          <Link href={`${here}&andra=${d.id}`} className="rounded px-1.5 py-1 text-xs font-semibold text-primary-ink hover:underline">
                            {t("board.edit", "Ändra")}
                          </Link>
                          <form action={deleteDecision.bind(null, clubId, d.id)} className="inline">
                            <button aria-label={`${t("board.remove", "Ta bort")}: ${d.text}`} className="size-8 rounded text-muted hover:bg-surface-muted hover:text-danger">
                              ×
                            </button>
                          </form>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function YearTag({ children }: { children: ReactNode }) {
  return (
    <span className="ml-2 inline-flex items-center rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-muted">
      {children}
    </span>
  );
}

function Kpi({ value, label, danger }: { value: number; label: string; danger?: boolean }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className={`num text-2xl sm:text-3xl leading-none ${danger ? "text-danger" : ""}`}>{value}</div>
      <div className="mt-1.5 text-sm text-muted">{label}</div>
    </div>
  );
}
