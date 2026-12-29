import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { AVAILABILITY_LABELS, daysAgo } from "@/lib/staff-tabs/fitness";
import { ABSENCE_LABELS } from "@/lib/staff-tabs/absences";
import {
  loadAbsences,
  loadAvailability,
  loadSessions,
  loadSquad,
  requireStaffTab,
} from "@/lib/staff-tabs/data";
import { card } from "../../spelide/ui";
import { SessionForm } from "./session-form";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Närvaro – ${APP_NAME}` };

export default function AttendancePage({
  params,
  searchParams,
}: PageProps<"/klubb/[clubId]/fys/narvaro">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <Attendance params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const KIND_LABELS = { training: "Träning", gym: "Gym" } as const;

async function Attendance({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/fys/narvaro">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <AttendanceKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function AttendanceKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { pass } = query;
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const squad = await loadSquad(context.supabase, context.team.id, null);
  const ids = squad.map((p) => p.id);
  const [sessions, availability, absences] = await Promise.all([
    loadSessions(context.supabase, context.team.id, null),
    loadAvailability(context.supabase, ids),
    // From a month back, so a session entered afterwards still knows who was away.
    loadAbsences(context.supabase, ids, daysAgo(31)),
  ]);
  const editing =
    typeof pass === "string" ? sessions.find((s) => s.id === pass) : undefined;

  return (
    <>
      <div>
        <div className="flex items-center gap-2">
          <EditableText
            as="h1"
            className="text-2xl font-semibold"
            {...te("fitness.attendance.title", "Närvaro")}
          />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "fitness.attendance.intro",
                "Välj om passet börjar med alla eller ingen närvarande, och tryck sedan på dem som avviker. Spelare som inte är spelbara är förvalda som frånvarande.",
              )}
            />
          </InfoTip>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {context.access.writeFitness ? (
          <SessionForm
            key={editing?.id ?? "new"}
            clubId={clubId}
            session={editing ?? null}
            players={squad.map((p) => ({
              id: p.id,
              name: p.fullName,
              // Not Spelbar (Begränsad or Ej spelbar) starts as absent (TJ, 2026-12-28).
              unavailable:
                (availability.get(p.id) ?? "available") !== "available",
              why:
                (availability.get(p.id) ?? "available") === "available"
                  ? null
                  : AVAILABILITY_LABELS[availability.get(p.id)!],
              away: absences
                .filter((a) => a.playerId === p.id)
                .map((a) => ({
                  label: ABSENCE_LABELS[a.reason],
                  fromOn: a.fromOn,
                  untilOn: a.untilOn,
                })),
            }))}
          />
        ) : (
          <p className={card}>
            {t(
              "fitness.attendance.readOnly",
              "Tränare och admins registrerar närvaron.",
            )}
          </p>
        )}
        <section aria-labelledby="sessions" className={card}>
          <h2 id="sessions" className="text-lg font-semibold">
            {t("fitness.attendance.recent", "Senaste passen")}
          </h2>
          {sessions.length === 0 ? (
            <p className="text-sm text-muted">
              {t("fitness.attendance.none", "Inga pass registrerade än.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {sessions.slice(0, 15).map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 py-2 text-sm"
                >
                  <span>
                    <b>{s.heldOn}</b> · {KIND_LABELS[s.kind]} ·{" "}
                    {t(
                      "fitness.attendance.present",
                      "{n} av {total} närvarande",
                    )
                      .replace(
                        "{n}",
                        String(
                          squad.length -
                            s.absent.filter((id) =>
                              squad.some((p) => p.id === id),
                            ).length,
                        ),
                      )
                      .replace("{total}", String(squad.length))}
                  </span>
                  {context.access.writeFitness && (
                    <Link
                      href={`?pass=${s.id}`}
                      className="inline-flex min-h-11 items-center px-2 font-medium text-primary-ink underline"
                    >
                      {t("common.edit", "Ändra")}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
