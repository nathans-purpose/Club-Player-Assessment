import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { TrainingPitch } from "@/components/training-pitch";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { POSITION_GROUPS } from "@/lib/playing-idea/attributes";
import {
  ABSENCE_LABELS,
  type PlayerAvailability,
} from "@/lib/staff-tabs/absences";
import {
  loadPlayerAvailability,
  loadSquad,
  requireStaffTab,
  type SquadPlayer,
} from "@/lib/staff-tabs/data";
import type { Availability } from "@/lib/staff-tabs/fitness";
import { loadHomePlans } from "@/lib/training-plan/data";
import {
  FOCUS_COLORS,
  FOCUS_LABELS,
  FOCUSES,
  minutesByFocus,
  pad,
  timeline,
  todayIso,
  totalMinutes,
  viewOf,
  whenLabel,
  type TrainingPlan,
} from "@/lib/training-plan/model";
import { shortDate } from "./tillganglighet/dates";
import { keepPage } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Träning – ${APP_NAME}` };

// Träning › Översikt (TJ, 2026-12-28): half the page is the squad as small
// tiles coloured by availability, the other half the coming training plan.
// A press anywhere on a half opens its tab: Tillgänglighet or Träningsplan.

const STATUS_WORD: Record<Availability, string> = {
  available: "Spelbar",
  limited: "Osäker",
  unavailable: "Borta",
};
const STATUS_DOT: Record<Availability, string> = {
  available: "bg-scale-high",
  limited: "bg-scale-mid",
  unavailable: "bg-scale-low",
};
const STATUS_TILE: Record<Availability, string> = {
  available: "border-l-scale-high",
  limited: "border-l-scale-mid bg-scale-mid/10",
  unavailable: "border-l-scale-low bg-scale-low/10",
};

export default function TrainingOverviewPage({
  params,
}: PageProps<"/klubb/[clubId]/fys">) {
  return (
    <Suspense
      fallback={
        <p className="loading-note text-muted">
          {t("common.loading", "Laddar …")}
        </p>
      }
    >
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({ params }: Pick<PageProps<"/klubb/[clubId]/fys">, "params">) {
  const { clubId } = await params;
  return <OverviewKept clubId={clubId} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function OverviewKept({ clubId }: { clubId: string }) {
  "use cache: private";
  keepPage();
  const context = await requireStaffTab(clubId);
  if (!context) notFound();
  const today = todayIso();
  const squad = await loadSquad(
    context.supabase,
    context.team.id,
    context.season?.id ?? null,
  );
  const [availability, plans] = await Promise.all([
    loadPlayerAvailability(
      context.supabase,
      squad.map((p) => ({ id: p.id, name: p.fullName })),
      today,
    ),
    loadHomePlans(context.supabase, context.team.id, today),
  ]);
  const base = `/klubb/${clubId}/fys`;

  return (
    <>
      <div className="flex items-center gap-2">
        <EditableText
          as="h1"
          className="text-2xl font-semibold"
          {...te("fitness.overview.title", "Översikt")}
        />
        <InfoTip label={t("common.aboutPage", "Om sidan")}>
          <EditableText
            as="p"
            {...te(
              "fitness.overview.intro",
              "Vilka som kan träna och nästa träningspass. Tryck på en halva för att öppna Tillgänglighet eller Träningsplan.",
            )}
          />
        </InfoTip>
      </div>
      {/* Two halves of the same height (TJ: tiles side by side are equally high). */}
      <div className="grid gap-3 lg:grid-cols-2 lg:items-stretch">
        <AvailabilityHalf
          href={`${base}/tillganglighet`}
          squad={squad}
          availability={availability}
        />
        <PlanHalf href={`${base}/plan`} plans={plans} />
      </div>
    </>
  );
}

/**
 * A half that opens its tab on a press anywhere: the heading's link
 * stretches over the whole card, so the content stays readable text.
 */
function Half({
  href,
  title,
  linkLabel,
  aside,
  children,
}: {
  href: string;
  title: string;
  linkLabel: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="card card-glow relative flex min-w-0 flex-col gap-3 p-4 outline-primary/45 transition-[translate,outline-color] duration-150 hover:-translate-y-0.5 hover:outline-1 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-primary-ink max-sm:p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold">
          <Link
            href={href}
            aria-label={linkLabel}
            className="after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:outline-none"
          >
            {title}
          </Link>
        </h2>
        <span className="flex items-center gap-2 text-sm text-muted">
          {aside}
          <span aria-hidden="true" className="text-lg leading-none">
            ›
          </span>
        </span>
      </div>
      {children}
    </section>
  );
}

function AvailabilityHalf({
  href,
  squad,
  availability,
}: {
  href: string;
  squad: SquadPlayer[];
  availability: PlayerAvailability[];
}) {
  const byId = new Map(availability.map((a) => [a.id, a]));
  // Within each status: goalkeepers to forwards, then by shirt number, as in Trupp.
  const order = (p: SquadPlayer) =>
    p.group ? POSITION_GROUPS.indexOf(p.group) : POSITION_GROUPS.length;
  const number = (p: SquadPlayer) =>
    p.shirtNumber && /^\d+$/.test(p.shirtNumber) ? Number(p.shirtNumber) : 999;
  // TJ, 2026-12-28: those away first, then the doubtful, then the rest.
  const rank: Record<Availability, number> = {
    unavailable: 0,
    limited: 1,
    available: 2,
  };
  const statusRank = (p: SquadPlayer) =>
    rank[byId.get(p.id)?.status ?? "available"];
  const players = [...squad].sort(
    (a, b) =>
      statusRank(a) - statusRank(b) ||
      order(a) - order(b) ||
      number(a) - number(b) ||
      a.fullName.localeCompare(b.fullName, "sv"),
  );
  const count = (s: Availability) =>
    availability.filter((a) => a.status === s).length;
  const date = (d: string) => shortDate(d);
  // The same words as Hem's Tillgänglighet.
  const COUNT_LABEL: Record<Availability, string> = {
    available: t("home.away.ready", "{n} spelbara"),
    limited: t("home.away.doubtfulCount", "{n} osäkra"),
    unavailable: t("home.away.awayCount", "{n} borta"),
  };
  // What a yellow or red tile says: why only for a holiday, studies and the
  // like (an injury's cause stays with the medical staff), and until when.
  const detail = (a: PlayerAvailability | undefined): string | null => {
    if (!a) return null;
    if (a.status !== "available") {
      if (a.reason) {
        const label = ABSENCE_LABELS[a.reason];
        return a.until
          ? t("home.availability.reasonUntil", "{reason} till {date}")
              .replace("{reason}", label)
              .replace("{date}", date(a.until))
          : label;
      }
      if (a.until)
        return t("home.away.back", "tillbaka ca {date}").replace(
          "{date}",
          date(a.until),
        );
      return null;
    }
    if (a.coming)
      return t("home.availability.coming", "{reason} från {date}")
        .replace("{reason}", ABSENCE_LABELS[a.coming.reason].toLowerCase())
        .replace("{date}", date(a.coming.fromOn));
    return null;
  };

  return (
    <Half
      href={href}
      title={t("fitness.overview.availability", "Tillgänglighet")}
      linkLabel={t("fitness.overview.openAvailability", "Öppna Tillgänglighet")}
      aside={
        squad.length > 0 && (
          <span className="flex flex-wrap gap-x-3">
            {(["available", "limited", "unavailable"] as const).map((s) => (
              <span key={s} className="whitespace-nowrap">
                <span
                  className={`mr-1 inline-block size-2 rounded-full ${STATUS_DOT[s]}`}
                  aria-hidden="true"
                />
                {COUNT_LABEL[s].replace("{n}", String(count(s)))}
              </span>
            ))}
          </span>
        )
      }
    >
      {squad.length === 0 ? (
        <p className="text-muted">
          {t("fitness.noPlayers", "Laget har inga spelare än.")}
        </p>
      ) : (
        <ul
          aria-label={t("fitness.overview.squad", "Truppen")}
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4"
        >
          {players.map((p) => {
            const a = byId.get(p.id);
            const status = a?.status ?? "available";
            const note = detail(a);
            return (
              <li
                key={p.id}
                className={`flex min-w-0 flex-col gap-0.5 rounded-xl border border-border border-l-4 bg-surface/60 px-2.5 py-2 ${STATUS_TILE[status]}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-number text-base font-bold leading-none tabular-nums text-primary-ink">
                    {p.shirtNumber ?? "–"}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] font-medium text-muted">
                    <span
                      className={`inline-block size-2 rounded-full ${STATUS_DOT[status]}`}
                      aria-hidden="true"
                    />
                    {STATUS_WORD[status]}
                  </span>
                </span>
                <span
                  className="truncate text-sm font-semibold"
                  title={p.fullName}
                >
                  {p.fullName}
                </span>
                <span className="min-h-4 truncate text-[11px] leading-4 text-muted">
                  {note ?? ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Half>
  );
}

function PlanHalf({
  href,
  plans,
}: {
  href: string;
  plans: { coming: TrainingPlan[]; latest: TrainingPlan | null };
}) {
  const next = plans.coming[0] ?? null;
  const shown = next ?? plans.latest;
  const later = plans.coming.slice(1, 4);
  return (
    <Half
      href={href}
      title={t("fitness.overview.plan", "Träningsplan")}
      linkLabel={t("fitness.overview.openPlan", "Öppna Träningsplan")}
      aside={
        shown
          ? next
            ? t("home.plan.next", "Nästa pass")
            : t("home.plan.latest", "Senaste passet")
          : null
      }
    >
      {!shown ? (
        <p className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border p-6 text-muted">
          {t("fitness.overview.noPlan", "Inget pass planerat än")}
        </p>
      ) : (
        <PlanSummary plan={shown} later={later} />
      )}
    </Half>
  );
}

function PlanSummary({
  plan,
  later,
}: {
  plan: TrainingPlan;
  later: TrainingPlan[];
}) {
  const parts = timeline(plan.parts);
  const first = parts[0];
  const total = totalMinutes(plan.parts);
  const byFocus = minutesByFocus(plan.parts);
  return (
    // TJ, 2026-12-28: on a computer the pitch stands upright beside the
    // text, which suits the half's tall shape; the phone keeps it lying down.
    <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-4">
      <span className="hidden min-h-72 w-[42%] shrink-0 overflow-hidden rounded-xl bg-[#1d5434] lg:block">
        <TrainingPitch
          orientation="vertical"
          view={viewOf(first ?? { exercises: [] })}
          exercises={first?.exercises ?? []}
          labels={false}
          decorative
          className="block h-full w-full"
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div>
          <p className="truncate text-base font-semibold">
            {plan.title || t("home.plan.untitled", "Pass utan namn")}
          </p>
          <p className="text-sm text-muted tabular-nums first-letter:uppercase">
            {whenLabel(plan)} · {total} min · {parts.length}{" "}
            {parts.length === 1 ? "del" : "delar"}
          </p>
        </div>
        {/* On the phone the pitch lies down under the title. */}
        <span className="block h-44 w-full overflow-hidden rounded-xl bg-[#1d5434] lg:hidden">
          <TrainingPitch
            view={viewOf(first ?? { exercises: [] })}
            exercises={first?.exercises ?? []}
            labels={false}
            decorative
            className="block h-full w-full"
          />
        </span>
        {total > 0 && (
          <span className="flex flex-col gap-1">
            <span
              className="flex h-2 overflow-hidden rounded-full bg-surface-muted"
              aria-hidden="true"
            >
              {FOCUSES.map((f) =>
                byFocus[f] ? (
                  <span
                    key={f}
                    style={{
                      width: `${(byFocus[f] / total) * 100}%`,
                      background: FOCUS_COLORS[f],
                    }}
                  />
                ) : null,
              )}
            </span>
            <span className="flex flex-wrap gap-x-3 text-xs text-muted">
              {FOCUSES.filter((f) => byFocus[f]).map((f) => (
                <span key={f} className="whitespace-nowrap">
                  <span
                    className="mr-1 inline-block size-2 rounded-full"
                    style={{ background: FOCUS_COLORS[f] }}
                    aria-hidden="true"
                  />
                  {FOCUS_LABELS[f]} {byFocus[f]} min
                </span>
              ))}
            </span>
          </span>
        )}
        {parts.length > 0 && (
          <ol
            aria-label={t("home.plan.parts", "Delar")}
            className="flex flex-col"
          >
            {parts.map((part, i) => (
              <li
                key={part.id}
                className="flex min-h-8 items-center gap-2 border-b border-border text-sm last:border-b-0"
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: FOCUS_COLORS[part.focus] }}
                  aria-hidden="true"
                />
                <span className="w-20 shrink-0 text-xs text-muted tabular-nums">
                  {pad(part.from)}–{pad(part.to)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {part.exercises
                    .map((e) => e.name)
                    .filter(Boolean)
                    .join(" + ") || `Del ${i + 1}`}
                </span>
              </li>
            ))}
          </ol>
        )}
        {later.length > 0 && (
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">
              {t("home.plan.later", "Sedan")}
            </span>
            <ul className="flex flex-col">
              {later.map((p) => (
                <li
                  key={p.id}
                  className="flex min-h-8 items-center gap-2 border-b border-border text-sm last:border-b-0"
                >
                  <span className="w-28 shrink-0 text-xs text-muted tabular-nums">
                    {whenLabel(p)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {p.title || t("home.plan.untitled", "Pass utan namn")}
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    {totalMinutes(p.parts)} min
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
