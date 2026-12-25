import Link from "next/link";
import { EVENT_COLORS, WEEKDAY_SHORT, type CalendarDay, type CalendarEvent } from "@/lib/home/calendar";
import { MONTHS_SHORT } from "@/lib/board/model";
import { t } from "@/lib/i18n";

/** How many events a day shows before "+n till". */
const SHOWN = 2;

// The calendar strip at the bottom of Hem: two days back, today, and the
// coming two weeks, from the left edge to the right. A phone shows about
// five days and slides sideways for the rest.
export function CalendarStrip({ base, days }: { base: string; days: CalendarDay[] }) {
  const empty = days.every((d) => d.events.length === 0);
  return (
    <section aria-labelledby="home-calendar" className="home-calendar card rounded-2xl p-1.5 sm:px-2" data-testid="home-calendar">
      {/* No heading row, to keep Hem on one screen: the strip explains itself. */}
      <h2 id="home-calendar" className="sr-only">
        {t("home.calendar.title", "Kalender")}
      </h2>
      {empty && <p className="px-1 pb-1 text-xs text-muted">{t("home.calendar.empty", "Inget inplanerat de närmaste två veckorna.")}</p>}
      {/* Focusable, so the days that slide in from the side can be reached with the keyboard too. */}
      <ol
        tabIndex={0}
        aria-labelledby="home-calendar"
        className="home-calendar-days focus-visible:outline-2 focus-visible:outline-primary-ink -mx-1 grid snap-x snap-mandatory auto-cols-[calc((100%-1rem)/5)] grid-flow-col gap-1 overflow-x-auto px-1 sm:auto-cols-[minmax(4.75rem,1fr)] sm:snap-none lg:auto-cols-[minmax(0,1fr)] lg:overflow-x-hidden">
        {days.map((day, i) => (
          <Day key={day.date} base={base} day={day} first={i === 0} />
        ))}
      </ol>
    </section>
  );
}

function Day({ base, day, first }: { base: string; day: CalendarDay; first: boolean }) {
  const dayNum = Number(day.date.slice(8, 10));
  // The month under the first day and wherever a new month starts.
  const month = dayNum === 1 || first ? MONTHS_SHORT[Number(day.date.slice(5, 7)) - 1] : null;
  const label = `${WEEKDAY_SHORT[day.weekday]} ${dayNum}${month ? ` ${month}` : ""}`;
  return (
    <li
      className={`relative flex min-w-0 snap-start flex-col gap-0.5 rounded-xl px-1 py-0.5 ${day.isToday ? "bg-surface-muted ring-1 ring-primary" : ""} ${day.weekday === 1 && !day.isToday ? "border-l border-border" : ""}`}
      aria-current={day.isToday ? "date" : undefined}
    >
      <div className={`flex items-baseline gap-1 overflow-hidden whitespace-nowrap px-0.5 text-[11px] leading-tight ${day.isToday ? "font-semibold text-primary-ink" : "text-muted"}`}>
        {day.isToday ? (
          <>
            <span>{t("home.calendar.today", "Idag")}</span>
            <span className="num">{dayNum}</span>
          </>
        ) : (
          <span>
            <span className={day.weekday >= 6 && !day.isPast ? "text-danger" : ""}>{WEEKDAY_SHORT[day.weekday]}</span>{" "}
            <span className={`num ${day.isPast ? "" : "text-foreground"}`}>{dayNum}</span>
            {month && <span> {month}</span>}
          </span>
        )}
        <span className="sr-only">{label}</span>
      </div>
      <ul className="flex min-h-[2.375rem] flex-col gap-0.5">
        {day.events.slice(0, SHOWN).map((event, i) => (
          // A finger gets one 44 px event a day, a mouse two of 24 px (see globals.css).
          <li key={event.key} className={i > 0 ? "home-calendar-second" : undefined}>
            <EventChip base={base} event={event} twoLines={day.events.length === 1} />
          </li>
        ))}
        <MoreLine events={day.events} from={SHOWN} className="home-calendar-more-mouse" />
        <MoreLine events={day.events} from={1} className="home-calendar-more-touch" />
      </ul>
    </li>
  );
}

/** "+2 till" under a day's events, with the rest on hover. */
function MoreLine({ events, from, className }: { events: CalendarEvent[]; from: number; className: string }) {
  const extra = events.length - from;
  if (extra <= 0) return null;
  return (
    <li className={`${className} px-1 text-[11px] leading-tight text-muted`} title={events.slice(from).map((e) => e.detail).join("\n")}>
      {t("home.calendar.more", "+{n} till").replace("{n}", String(extra))}
    </li>
  );
}

/** A day with one event lets its text run over two lines; with more, each gets one. */
function EventChip({ base, event, twoLines }: { base: string; event: CalendarEvent; twoLines: boolean }) {
  const color = EVENT_COLORS[event.kind];
  const style = {
    borderLeftColor: color,
    background: event.planned ? "transparent" : `color-mix(in srgb, ${color} 14%, transparent)`,
  };
  const className = `block ${twoLines ? "" : "truncate"} rounded-md border-l-[3px] px-1 py-0.5 text-[11px] font-medium leading-tight ${event.planned ? "border border-dashed border-border" : ""}`;
  // The two-line clamp sits on an inner span, so a third line can't show in the chip's padding.
  const text = (
    <span className={twoLines ? "line-clamp-2 break-words" : undefined}>
      {event.time && <span className="num mr-1 text-muted">{event.time}</span>}
      {event.title}
    </span>
  );
  return event.path ? (
    <Link
      href={`${base}/${event.path}`}
      className={`peek grid content-center ${className} min-h-[24px]`}
      style={style}
      title={event.detail}
      aria-label={event.detail}
    >
      {text}
    </Link>
  ) : (
    <span className={className} style={style} title={event.detail}>
      {text}
    </span>
  );
}
