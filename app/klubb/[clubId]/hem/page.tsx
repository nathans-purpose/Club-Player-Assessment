import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { ROLE_COOKIE, type HomeSize } from "@/lib/home/summary";
import { phoneFillsRow } from "@/lib/home/custom";
import { loadHomeChoice } from "@/lib/home/custom-data";
import { t, te } from "@/lib/i18n";
import { loadClubNav } from "@/lib/navigation/data";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { buildCalendar, calendarDates, type CalendarShow } from "@/lib/home/calendar";
import { loadCalendarRows } from "@/lib/home/calendar-data";
import { loadDynamicHome } from "@/lib/home/dynamic-data";
import { SITUATION_LABELS } from "@/lib/home/situation";
import { CalendarStrip } from "./calendar-strip";
import { DynamicPrompt } from "./dynamic-prompt";
import { RoleSwitch } from "./role-switch";
import { cardKey, NEEDS_TEAM, renderHomeCards } from "./home-cards";

export const metadata: Metadata = { title: `Hem – ${APP_NAME}` };

// Hem: a short summary of everything in the app, meant to fit one computer
// screen. Each card shows a number or a small chart and links to the page
// with the details. The cards follow the member's role, like the menu.
// On a phone Hem is exactly one screen high (TJ, 2026-12-30: "allt på en
// sida"): the cards share what is left and what doesn't fit scrolls inside.
export default function HomePage({ params, searchParams }: PageProps<"/klubb/[clubId]/hem">) {
  return (
    <main className="home-page mx-auto flex w-full flex-col gap-(--home-gap) p-(--home-gap) lg:flex-1 max-sm:h-[calc(100dvh-4px)]">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Home params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Home({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/hem">, "params" | "searchParams">) {
  const { clubId } = await params;
  const { roll } = await searchParams;
  const context = await requireClubMember(clubId);
  const nav = await loadClubNav(clubId);
  const { supabase, team, season } = context;
  // With several roles, Hem shows one role's cards at a time: the one asked for, else the last chosen on this device, else the main role.
  // Each person may arrange their own Hem under Inställningar (TJ, 2026-12-26); the role's Hem is the default.
  const roles = nav?.homeRoles ?? [];
  const remembered = (await cookies()).get(`${ROLE_COOKIE}-${clubId}`)?.value;
  const [choice, calendar] = await Promise.all([
    loadHomeChoice(supabase, clubId, nav, [typeof roll === "string" ? roll : undefined, remembered]),
    loadSeasonCalendar(supabase, season?.id),
  ]);
  const homeRole = choice.role;
  const base = `/klubb/${clubId}`;
  const today = new Date().toISOString().slice(0, 10);

  // Dynamiskt Hem (TJ, 2027-01-01): with it on, the cards follow the situation
  // (preseason, the day before a match …); otherwise the member's own Hem or the role's.
  const home = await loadDynamicHome(supabase, choice, { clubId, seasonId: season?.id ?? null, calendar, today });
  const slots = home.slots;

  // The calendar strip at the bottom follows the menu: matches, training, Styrelse.
  const menu = nav?.menu.main ?? [];
  const show: CalendarShow = {
    matches: menu.includes("match"),
    training: menu.includes("training"),
    board: menu.includes("board"),
    squad: menu.includes("squad"),
    seasonPage: menu.includes("season"),
  };
  const stripDates = calendarDates(today);

  // The cards and the calendar strip, read side by side.
  const [rendered, stripRows] = await Promise.all([
    renderHomeCards({ clubId, context, nav, slots }),
    loadCalendarRows(supabase, {
      clubId,
      teamId: team?.id ?? null,
      seasonId: season?.id ?? null,
      from: stripDates[0],
      to: stripDates[stripDates.length - 1],
      show,
      userId: context.userId,
    }),
  ]);
  const stripDays = buildCalendar({ today, show, season: calendar, ...stripRows });

  return (
    <>
      {/*
        No "Hem" heading, season line, "Alla notiser" or to-do strip (TJ,
        2026-12-26): the menu shows where you are, and the red mark on
        Notiser that something waits, so the cards move up. A phone keeps the heading row, since the menu
        button sits there; the role switch shows for members with several roles.
      */}
      {home.offered && home.dynamic === null && <DynamicPrompt clubId={clubId} />}
      <div className={`flex items-center gap-x-3 ${roles.length > 1 || home.situation ? "" : "sm:sr-only"}`}>
        <EditableText as="h1" className="text-xl font-semibold sm:sr-only" {...te("home.title", "Hem")} />
        {homeRole && roles.length > 1 && (
          <RoleSwitch
            clubId={clubId}
            current={homeRole.area}
            roles={roles.map(({ area, name }) => ({ area, name }))}
            labels={{ button: t("home.role.switch", "Byt roll"), heading: t("home.role.heading", "Visa Hem för") }}
          />
        )}
        {home.situation && (
          <span
            // On a phone the row is shared with the menu and the icons: with a role switch there is no room, so the label stays on the computer.
            className={`shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary-ink ${roles.length > 1 ? "max-sm:hidden" : ""}`}
            data-testid="home-situation"
            title="Hem följer läget. Ändras under Inställningar › Anpassa Hem."
          >
            {SITUATION_LABELS[home.situation]}
          </span>
        )}
      </div>

      {slots.length === 0 || (!team && !slots.some((slot) => !NEEDS_TEAM.has(slot.card))) ? (
        <EditableText as="p" className="card p-4" {...te("settings.noTeam", "Klubben har inget lag ännu.")} />
      ) : (
        <div className="home-grid grid grid-flow-row-dense grid-cols-2 gap-(--home-gap) max-sm:min-h-0 max-sm:flex-1 max-sm:auto-rows-[minmax(0,1fr)] xl:flex-1 xl:auto-rows-fr sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {slots
            .filter((slot) => team || !NEEDS_TEAM.has(slot.card))
            .map((slot, i, shown) => (
              <div
                key={slot.card}
                className={`flex min-w-0 *:flex-1 home-tile max-sm:min-h-0 ${SIZE_CLASS[slot.size]} ${
                  slot.card === "upcoming" ? "max-sm:order-last max-sm:col-span-2" : phoneFillsRow(shown, i) ? "max-sm:col-span-2" : ""
                }`}
              >
                {rendered.get(cardKey(slot))}
              </div>
            ))}
        </div>
      )}

      <CalendarStrip base={base} days={stripDays} />
    </>
  );
}

/** A wide card takes two places side by side, a tall one two on top of each other Not on a tablet's one column, and not on a phone, where every card is a small tile; only Närmaste, the fifth of the board's, fills the last row there. */
const SIZE_CLASS: Record<HomeSize, string> = {
  small: "",
  wide: "md:col-span-2",
  tall: "md:row-span-2",
};
