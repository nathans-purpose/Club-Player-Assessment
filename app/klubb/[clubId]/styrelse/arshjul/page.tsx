import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { loadBoardYear, loadCalendarItems, loadMeetings, requireBoard } from "@/lib/board/data";
import { boardYearLabel, boardYearRange } from "@/lib/board/year";
import {
  CALENDAR_KIND_COLORS,
  CALENDAR_KIND_LABELS,
  type CalendarItem,
  type CalendarKind,
  daysLabel,
  daysUntil,
  monthName,
  MONTHS_SHORT,
  seasonWheelDates,
  shortDate,
  wheelEntries,
  type WheelEntry,
  yearEntries,
} from "@/lib/board/model";
import { t } from "@/lib/i18n";
import { loadSeasonCalendar } from "@/lib/season/calendar-data";
import { applyCalendarTemplate, deleteCalendarItem, saveCalendarItem, setBoardYearStart } from "../actions";
import { buttonPrimary, buttonQuiet, field, label, linkButton } from "../ui";
import { keepPage, type SearchQuery } from "@/lib/navigation/keep-page";

export const metadata: Metadata = { title: `Årshjul – Styrelse – ${APP_NAME}` };

type Props = PageProps<"/klubb/[clubId]/styrelse/arshjul">;

const KIND_COLORS = CALENDAR_KIND_COLORS;

// Årshjul: what happens in the club's year, as a wheel, and the next things
// in a list beside it. The board's own items come back every year; meetings
// and the season's dates are shown from where they are kept.
export default function YearPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <Year params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Year({ params, searchParams }: Props) {
  const { clubId } = await params;
  return <YearKept clubId={clubId} query={{ ...(await searchParams) }} />;
}

// Kept in the browser, so the menu can load it ahead of the click (lib/navigation/keep-page.ts).
async function YearKept({ clubId, query }: { clubId: string; query: SearchQuery }) {
  "use cache: private";
  keepPage();
  const { supabase, access: boardAccess, activeSeason } = await requireBoard(clubId);
  const year = await loadBoardYear(clubId);
  // Every year has its own wheel; an earlier one is looked at, not changed.
  const access = { ...boardAccess, board: boardAccess.board && !year.past };
  const today = new Date().toISOString().slice(0, 10);
  const range = boardYearRange(year.viewed, year.startMonth);
  const [items, meetings, calendar] = await Promise.all([
    loadCalendarItems(supabase, clubId, year.viewed),
    loadMeetings(supabase, clubId),
    year.past ? null : loadSeasonCalendar(supabase, activeSeason?.id),
  ]);
  const seasonDates = seasonWheelDates(calendar);
  const entries = year.past ? yearEntries(items, meetings, range) : wheelEntries({ items, meetings, seasonDates }, today);
  const next = year.past ? entries : entries.slice(0, 9);
  const yearLabel = boardYearLabel(year.viewed, year.startMonth);
  const editing = access.board ? items.find((i) => i.id === query.andra) : undefined;
  const adding = access.board && query.ny === "1";
  const base = `/klubb/${clubId}/styrelse/arshjul`;
  const nextMeeting = meetings.filter((m) => m.heldOn >= today).sort((a, b) => a.heldOn.localeCompare(b.heldOn))[0];

  return (
    <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[1fr_26rem]">
      <section aria-labelledby="wheel" className="card flex flex-col p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="wheel" className="font-semibold">
            {t("board.year.title", "Året")} <span className="num text-muted">{yearLabel}</span>
          </h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-muted">
            {(Object.keys(CALENDAR_KIND_LABELS) as CalendarKind[]).map((k) => (
              <li key={k} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: KIND_COLORS[k] }} aria-hidden="true" />
                {CALENDAR_KIND_LABELS[k]}
              </li>
            ))}
          </ul>
        </div>
        {items.length === 0 && access.board && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-surface-muted p-3 text-sm">
            <p className="flex-1">
              {t("board.year.empty", "Börja med det som brukar återkomma i en idrottsförening: årsmöte, budget, bokslut, LOK-stöd och bidrag. Allt går att ändra.")}
            </p>
            <form action={applyCalendarTemplate.bind(null, clubId)}>
              <button className={buttonPrimary}>{t("board.year.template", "Använd mallen")}</button>
            </form>
          </div>
        )}
        <YearWheel
          entries={entries}
          today={year.past ? range.to : today}
          nextMeeting={year.past ? null : (nextMeeting?.heldOn ?? null)}
          center={year.past ? { big: yearLabel, small: t("board.year.closed", "ett avslutat år") } : undefined}
        />
      </section>

      <section aria-labelledby="next" className="card flex min-h-0 flex-col p-5">
        <div className="flex items-center justify-between">
          <h2 id="next" className="font-semibold">
            {year.past ? t("board.year.all", "Hela året") : t("board.year.next", "Närmast")}
          </h2>
          {access.board && !adding && (
            <Link href={`${base}?ny=1`} className={linkButton}>
              + {t("board.year.add", "Lägg till")}
            </Link>
          )}
        </div>
        {(adding || editing) && <ItemForm clubId={clubId} item={editing} cancel={base} />}
        {next.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("board.year.nothing", "Inget inlagt för det kommande året.")}</p>
        ) : (
          <ul className={`mt-1 flex flex-col ${year.past ? "max-h-[min(66vh,40rem)] overflow-y-auto pr-1" : ""}`}>
            {next.map((e, i) => (
              <li key={e.key} className={`grid grid-cols-[5rem_1fr_auto] items-center gap-3 py-2.5 ${i ? "border-t border-border" : ""}`}>
                <span className="num text-sm leading-tight">
                  {e.exact ? shortDate(e.date, today) : monthName(Number(e.date.slice(5, 7)))}
                  {i === 0 && !year.past && (
                    <span className="block font-sans text-[11px] font-normal text-muted">{daysLabel(daysUntil(e.date, today))}</span>
                  )}
                </span>
                <span className="min-w-0 text-sm">
                  {e.itemId && access.board ? (
                    <Link href={`${base}?andra=${e.itemId}`} className="hover:underline">
                      {e.title}
                    </Link>
                  ) : (
                    e.title
                  )}
                  {(e.note || e.kind === "season") && (
                    <span className="block text-xs text-muted">{e.kind === "season" ? t("board.year.fromSeason", "Från Säsong") : e.note}</span>
                  )}
                </span>
                <span className="size-2 rounded-full" style={{ background: KIND_COLORS[e.kind] }} aria-label={CALENDAR_KIND_LABELS[e.kind]} />
              </li>
            ))}
          </ul>
        )}
        {access.board && <StartMonthForm clubId={clubId} startMonth={year.startMonth} />}
      </section>
    </div>
  );
}

/** When the board's year begins; the team's season has its own start. */
function StartMonthForm({ clubId, startMonth }: { clubId: string; startMonth: number }) {
  return (
    <form action={setBoardYearStart.bind(null, clubId)} className="mt-auto flex flex-wrap items-end gap-2 border-t border-border pt-3">
      <label className={`${label} flex-1`}>
        {t("board.year.startsIn", "Styrelsens år börjar i")}
        <select name="month" defaultValue={startMonth} className={field}>
          {MONTHS_SHORT.map((_, i) => (
            <option key={i} value={i + 1}>
              {monthName(i + 1)}
            </option>
          ))}
        </select>
      </label>
      <button className={buttonQuiet}>{t("board.save", "Spara")}</button>
      <p className="w-full text-xs text-muted">
        {t("board.year.startsInHint", "Gäller från nästa år. Lagets säsong har sitt eget årsskifte.")}
      </p>
    </form>
  );
}

function ItemForm({ clubId, item, cancel }: { clubId: string; item?: CalendarItem; cancel: string }) {
  return (
    <form action={saveCalendarItem.bind(null, clubId)} className="mt-3 flex flex-col gap-2 rounded-xl border border-border bg-surface p-3">
      {item && <input type="hidden" name="id" value={item.id} />}
      <label className={label}>
        {t("board.year.what", "Vad")}
        <input name="title" required maxLength={80} defaultValue={item?.title} className={field} />
      </label>
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <label className={label}>
          {t("board.year.month", "Månad")}
          <select name="month" defaultValue={item?.month ?? new Date().getMonth() + 1} className={field}>
            {MONTHS_SHORT.map((_, i) => (
              <option key={i} value={i + 1}>
                {monthName(i + 1)}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          {t("board.year.day", "Dag")}
          <input name="day" inputMode="numeric" pattern="[0-9]*" maxLength={2} defaultValue={item?.day ?? ""} className={field} />
        </label>
      </div>
      <label className={label}>
        {t("board.year.kind", "Sort")}
        <select name="kind" defaultValue={item?.kind ?? "board"} className={field}>
          <option value="board">{CALENDAR_KIND_LABELS.board}</option>
          <option value="finance">{CALENDAR_KIND_LABELS.finance}</option>
        </select>
      </label>
      <label className={label}>
        {t("board.year.note", "Kort notering")}
        <input name="note" maxLength={120} defaultValue={item?.note ?? ""} className={field} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={buttonPrimary}>{t("board.save", "Spara")}</button>
        <Link href={cancel} className={buttonQuiet}>
          {t("board.cancel", "Avbryt")}
        </Link>
        {item && (
          <button formAction={deleteCalendarItem.bind(null, clubId, item.id)} className={`${buttonQuiet} ml-auto text-danger`}>
            {t("board.remove", "Ta bort")}
          </button>
        )}
      </div>
    </form>
  );
}

/** The year as a ring of months, January at the top, with each entry as a dot outside the ring. */
function YearWheel({
  entries,
  today,
  nextMeeting,
  center,
}: {
  entries: WheelEntry[];
  today: string;
  nextMeeting: string | null;
  /** For an earlier year: its name in the middle instead of today, and no today mark. */
  center?: { big: string; small: string };
}) {
  const size = 640;
  const c = size / 2;
  const month = center ? -1 : Number(today.slice(5, 7)) - 1;
  const ang = (m: number, d: number) => ((m + (d - 1) / 30.5) / 12) * 2 * Math.PI - Math.PI / 2;
  const pt = (a: number, r: number) => [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
  const arc = (a0: number, a1: number, r0: number, r1: number) => {
    const [x0, y0] = pt(a0, r1);
    const [x1, y1] = pt(a1, r1);
    const [x2, y2] = pt(a1, r0);
    const [x3, y3] = pt(a0, r0);
    const big = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0} ${y0}A${r1} ${r1} 0 ${big} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${big} 0 ${x3} ${y3}Z`;
  };
  // Entries close together share a label line further out, so names don't run into each other.
  const placed = placeLabels(
    entries.map((e) => ang(Number(e.date.slice(5, 7)) - 1, e.exact ? Number(e.date.slice(8, 10)) : 16)),
    c,
    size,
  ).map((p, i) => ({ e: entries[i], ...p }));
  const todayAngle = ang(month, Number(today.slice(8, 10)));
  const [t0x, t0y] = pt(todayAngle, 146);
  const [t1x, t1y] = pt(todayAngle, 214);
  const days = nextMeeting ? daysUntil(nextMeeting, today) : null;
  return (
    <svg
      viewBox={`-70 0 ${size + 140} ${size}`}
      role="img"
      aria-label={t("board.year.wheel", "Årshjulet: årets punkter månad för månad")}
      className="mx-auto mt-2 max-h-[min(66vh,40rem)] w-full flex-1"
    >
      {MONTHS_SHORT.map((name, m) => {
        const [x, y] = pt(ang(m, 16), 180);
        return (
          <g key={name}>
            <path d={arc(ang(m, 1) + 0.008, ang(m + 1, 1) - 0.008, 150, 210)} fill={m === month ? "var(--tile)" : "var(--surface)"} stroke="var(--border)" strokeWidth="1" />
            <text x={x} y={y + 5} textAnchor="middle" fontSize="15" fontWeight={m === month ? 650 : 500} fill={m === month ? "var(--primary-ink)" : "var(--muted)"}>
              {name}
            </text>
          </g>
        );
      })}
      {!center && <line x1={t0x} y1={t0y} x2={t1x} y2={t1y} stroke="var(--foreground)" strokeWidth="2" />}
      {placed.map(({ e, a, lx, ly, right }) => {
        const [x, y] = pt(a, 226);
        const [ex, ey] = pt(a, 236);
        const tx = right ? lx + 4 : lx - 4;
        return (
          <g key={e.key}>
            <polyline points={`${ex},${ey} ${lx},${ly}`} fill="none" stroke="var(--border)" strokeWidth="1" />
            <circle cx={x} cy={y} r="6" fill={KIND_COLORS[e.kind]} stroke="var(--surface)" strokeWidth="2" />
            <text x={tx} y={ly + 4} textAnchor={right ? "start" : "end"} fontSize="12" fill="var(--foreground)">
              {e.title.length > 26 ? `${e.title.slice(0, 25)}…` : e.title}
            </text>
          </g>
        );
      })}
      <text x={c} y={c - 4} textAnchor="middle" fontSize="36" fontWeight="600" className="num" fill="var(--foreground)">
        {center ? center.big : shortDate(today)}
      </text>
      <text x={c} y={c + 22} textAnchor="middle" fontSize="13" fill="var(--muted)">
        {center
          ? center.small
          : days === null
          ? t("board.year.today", "idag")
          : days === 0
            ? t("board.year.meetingToday", "styrelsemöte idag")
            : days === 1
              ? t("board.year.meetingTomorrow", "styrelsemöte imorgon")
              : `idag, ${days} dagar till nästa möte`}
      </text>
    </svg>
  );
}

/**
 * Places labels on the left or right of the wheel, sorted top to bottom and
 * pushed apart so no two labels overlap (like the labels of a pie chart).
 */
function placeLabels(angles: number[], c: number, size: number): { a: number; lx: number; ly: number; right: boolean }[] {
  const gap = 17;
  const out = angles.map((a) => ({ a, lx: 0, ly: c + 262 * Math.sin(a), right: Math.cos(a) >= 0 }));
  for (const right of [true, false]) {
    const side = out.filter((o) => o.right === right).sort((p, q) => p.ly - q.ly);
    for (let i = 1; i < side.length; i++) side[i].ly = Math.max(side[i].ly, side[i - 1].ly + gap);
    const last = side.at(-1);
    if (last && last.ly > size - 8) {
      last.ly = size - 8;
      for (let i = side.length - 2; i >= 0; i--) side[i].ly = Math.min(side[i].ly, side[i + 1].ly - gap);
    }
    for (const o of side) {
      const dy = Math.min(Math.abs(o.ly - c), 255);
      const dx = Math.sqrt(262 * 262 - dy * dy);
      o.lx = c + (right ? 1 : -1) * Math.max(dx, 60);
    }
  }
  return out;
}
