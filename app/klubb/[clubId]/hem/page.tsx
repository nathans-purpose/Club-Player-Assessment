import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { requireClubMember } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { ROLE_COOKIE, type HomeSize } from "@/lib/home/summary";
import { loadHomeChoice } from "@/lib/home/custom-data";
import { t, te } from "@/lib/i18n";
import { loadClubNav } from "@/lib/navigation/data";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { buildCalendar, calendarDates, type CalendarShow } from "@/lib/home/calendar";
import { loadCalendarRows } from "@/lib/home/calendar-data";
import { CalendarStrip } from "./calendar-strip";
import { RoleSwitch } from "./role-switch";
import { cardKey, NEEDS_TEAM, renderHomeCards } from "./home-cards";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Hem – ${APP_NAME}` };

// Hem: a short summary of everything in the app, meant to fit one computer
// screen. Each card shows a number or a small chart and links to the page
// with the details. The cards follow the member's role, like the menu.
export default function HomePage({ params, searchParams }: PageProps<"/klubb/[clubId]/hem">) {
  return (
    <main className="home-page mx-auto flex w-full flex-col gap-(--home-gap) p-(--home-gap) lg:flex-1 max-sm:min-h-[calc(100dvh-4px)]">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Home params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Home({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/hem">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <HomeKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function HomeKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { roll } = query;
  const context = await requireClubMember(clubId);
  const nav = await loadClubNav(clubId);
  const { supabase, team, season } = context;
  // With several roles, Hem shows one role's cards at a time: the one asked for, else the last chosen on this device, else the main role.
  // Each person may arrange their own Hem under Inställningar (TJ, 2026-12-26); the role's Hem is the default.
  const roles = nav?.homeRoles ?? [];
  const remembered = (await cookies()).get(`${ROLE_COOKIE}-${clubId}`)?.value;
  const choice = await loadHomeChoice(supabase, clubId, nav, [typeof roll === "string" ? roll : undefined, remembered]);
  const homeRole = choice.role;
  const slots = choice.own ?? choice.standard;
  const base = `/klubb/${clubId}`;

  // The calendar strip at the bottom follows the menu: matches, training, Styrelse.
  const today = new Date().toISOString().slice(0, 10);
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
  const [rendered, stripRows, calendar] = await Promise.all([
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
    loadSeasonCalendar(supabase, season?.id),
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
      <div className={`flex items-center gap-x-3 ${roles.length > 1 ? "" : "sm:sr-only"}`}>
        <EditableText as="h1" className="text-xl font-semibold sm:sr-only" {...te("home.title", "Hem")} />
        {homeRole && roles.length > 1 && (
          <RoleSwitch
            clubId={clubId}
            current={homeRole.area}
            roles={roles.map(({ area, name }) => ({ area, name }))}
            labels={{ button: t("home.role.switch", "Byt roll"), heading: t("home.role.heading", "Visa Hem för") }}
          />
        )}
      </div>

      {slots.length === 0 || (!team && !slots.some((slot) => !NEEDS_TEAM.has(slot.card))) ? (
        <EditableText as="p" className="card p-4" {...te("settings.noTeam", "Klubben har inget lag ännu.")} />
      ) : (
        <div
          className={`home-grid grid grid-flow-row-dense grid-cols-2 gap-(--home-gap) xl:flex-1 xl:auto-rows-fr sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-3 ${
            slots.some((slot) => phoneFull(slots, slot.card)) ? "" : "max-sm:flex-1 max-sm:auto-rows-fr"
          }`}
        >
          {slots
            .filter((slot) => team || !NEEDS_TEAM.has(slot.card))
            .map((slot, i, shown) => (
              <div
                key={slot.card}
                className={`flex min-w-0 *:flex-1 home-tile ${SIZE_CLASS[slot.size]} ${
                  phoneFull(shown, slot.card)
                    ? `home-full max-sm:col-span-2 ${PHONE_FULL[slot.card]}`
                    : slot.card === "upcoming"
                      ? "max-sm:order-last max-sm:col-span-2"
                      : FILL_LAST(shown, i)
                        ? "max-sm:col-span-2"
                        : ""
                } ${shown.some((s) => phoneFull(shown, s.card)) && !phoneFull(shown, slot.card) ? "max-sm:order-6 max-sm:min-h-28" : ""}`}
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

/**
 * On a phone the tiles go two by two; with an odd number the last one fills
 * its row, so no gap is left (TJ: tiles side by side look even). The board's
 * Närmaste does this on its own.
 */
function FILL_LAST(shown: readonly { card: string }[], i: number): boolean {
  const tiles = shown.filter((s) => !phoneFull(shown, s.card));
  return shown[i] === tiles[tiles.length - 1] && tiles.length % 2 === 1 && !shown.some((s) => s.card === "upcoming");
}

/**
 * The cards a phone shows whole, across the screen (TJ, 2026-12-30: "same
 * kind of look as on the computer"), and where each goes on the phone:
 * who can play first, then the line-up, the next opponent, the training
 * plan and the table. Every other card stays a small tile, after them.
 */
const PHONE_FULL: Partial<Record<string, string>> = {
  away: "max-sm:order-1",
  tactics: "max-sm:order-2",
  nextOpponent: "max-sm:order-3",
  trainingPlan: "max-sm:order-4",
  table: "max-sm:order-5",
};


/** Whether a card shows whole on a phone. Tabell only does next to the coach's cards; on any other Hem it stays a tile. */
function phoneFull(shown: readonly { card: string }[], card: string): boolean {
  if (!PHONE_FULL[card]) return false;
  return card !== "table" || shown.some((s) => s.card !== "table" && PHONE_FULL[s.card]);
}
