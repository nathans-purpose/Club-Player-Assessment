"use client";

import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MenuIcon as Icon } from "@/components/menu-icon";
import { MetalSymbol } from "@/components/metal-logo";
import { OPEN_REPORT_EVENT } from "@/components/error-report/report-button";
import GlassSurface from "@/components/glass-surface/GlassSurface";
import "@/components/glass-surface/GlassSurface.css";
import { AppMenuBridge } from "@/components/app-bridge";
import { usePhoneMenu } from "@/components/side-rail";
import { SlidingMarker, usePendingHref } from "@/components/sliding-marker";
import { currentSubPage, type MenuItem } from "@/lib/navigation/menu";

export type NavSubLink = { path: string; label: string };
export type NavLink = {
  item: MenuItem;
  path: string;
  also?: readonly string[];
  label: string;
  badge?: number;
  /** The item's own pages (Möten, Beslut, Årshjul under Styrelse): shown under it in the menu. */
  subs?: NavSubLink[];
};
/** The menu's parts in the member's order (Anpassa menyn); an empty name has no heading. */
export type NavSection = { name: string; links: NavLink[] };
export type NavGroups = { sections: NavSection[]; more: NavLink[] };
export type NavCopy = {
  label: string;
  club: string;
  more: string;
  /** The person's staff role, e.g. Huvudtränare, and name: shown at the bottom of the menu. */
  role: string | null;
  person: string | null;
  open: string;
  close: string;
  badge: string;
  /** "Visa sidorna under {name}" / "Dölj …": the button that opens an item's pages in the menu. */
  showSubs: string;
  hideSubs: string;
  /** The phone's narrow bar of symbols, and its arrow to the whole menu. */
  quick: string;
  fullMenu: string;
  /** Felanmälan, next to the logo in the phone's menu. */
  report?: string;
};

/**
 * Felanmälan in the phone's menu, beside the logo (there is no logo in the
 * phone's top bar). Closes the menu and opens the form of the button in the
 * top bar, so the screenshot shows the page and not the menu.
 */
function MenuReportButton({ label, onClick, className = "" }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid="menu-report-button"
      onClick={() => {
        onClick();
        // After the menu has left the screen.
        requestAnimationFrame(() => window.dispatchEvent(new Event(OPEN_REPORT_EVENT)));
      }}
      className={`grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-danger ${className}`}
    >
      <span className="grid size-8 place-items-center rounded-full bg-danger/10 text-danger/80 ring-1 ring-danger/20">
        <svg viewBox="0 0 24 24" className="size-[1.05rem]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
        </svg>
      </span>
    </button>
  );
}

function useCurrent() {
  const pathname = usePathname();
  const { clubId } = useParams<{ clubId: string }>();
  // A pressed button is marked at once, while its page is on its way.
  const { pending, press } = usePendingHref();
  const at = pending ? pending.split("?")[0] : pathname;
  return {
    clubId,
    pending,
    press,
    isCurrent: (path: string, also: readonly string[] = []) =>
      [path, ...also].some((p) => {
        const href = `/klubb/${clubId}/${p}`;
        return at === href || at.startsWith(`${href}/`);
      }),
  };
}

/** The club's main pages as a list down the left side, like a manager game's menu. */
export function SideMenu({
  groups,
  copy,
  footer,
  tiles = false,
}: {
  groups: NavGroups;
  copy: NavCopy;
  footer?: ReactNode;
  /** On a phone: the pages as small tiles, three to a row, so the whole menu fits on the screen. */
  tiles?: boolean;
}) {
  const { clubId, isCurrent, pending, press } = useCurrent();
  const pathname = usePathname();
  const search = useSearchParams();
  // One item shows its pages at a time (TJ, 2026-12-24): the current one by
  // itself; opening another with its arrow closes the one that was open.
  // Undefined means "follow the page", null that the person closed it.
  const [openItem, setOpenItem] = useState<MenuItem | null | undefined>(undefined);
  const [openFor, setOpenFor] = useState(pathname);
  if (openFor !== pathname) {
    setOpenFor(pathname);
    setOpenItem(undefined);
  }
  const subsOpen = (l: NavLink, current: boolean) =>
    Boolean(l.subs?.length) && (openItem === undefined ? current : openItem === l.item);
  const subIndex = (l: NavLink) => {
    if (!l.subs) return null;
    const [path, query] = pending ? pending.split("?") : [pathname, search?.toString()];
    return currentSubPage(l.subs, `/klubb/${clubId}`, path, new URLSearchParams(query ?? ""));
  };
  const subsId = (l: NavLink) => `menu-subs-${l.item}`;

  /** The small arrow beside an item that opens or closes its pages in the menu, without leaving the page. */
  const subsToggle = (l: NavLink, open: boolean, className: string) => (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={subsId(l)}
      aria-label={(open ? copy.hideSubs : copy.showSubs).replace("{name}", l.label)}
      onClick={() => setOpenItem(open ? null : l.item)}
      className={`flex items-center justify-center rounded-full text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`size-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );

  const link = (l: NavLink) => {
    const current = isCurrent(l.path, l.also);
    if (tiles) return tile(l, current);
    const open = subsOpen(l, current);
    const sub = subIndex(l);
    return (
      <li key={l.item}>
        <div className="relative">
          <Link
            href={`/klubb/${clubId}/${l.path}`}
            onClick={(e) => press(e, `/klubb/${clubId}/${l.path}`)}
            aria-current={current ? (sub !== null ? "true" : "page") : undefined}
            data-marker-active={current ? "" : undefined}
            className={`menu-link flex min-h-11 items-center gap-3 overflow-hidden rounded-2xl border px-1.5 py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
              l.subs?.length ? "pr-10" : ""
            } ${
              current
                ? "border-[var(--glass-edge)] bg-[linear-gradient(100deg,color-mix(in_srgb,var(--primary)_16%,var(--surface)),color-mix(in_srgb,var(--accent)_7%,var(--surface)))] font-semibold"
                : "border-transparent hover:bg-surface-muted"
            }`}
          >
            {/* Just the icon; in the club colour on the current page. */}
            <span className={`icon-tile relative size-9 ${current ? "" : "!text-muted"}`}>
              <Icon item={l.item} />
              {/* While the menu is folded to icons, a count shows as a dot on the icon. */}
              {l.badge ? <span aria-hidden="true" className="rail-dot absolute top-1 right-1 size-2.5 rounded-full bg-danger ring-2 ring-surface" /> : null}
            </span>
            <span className="rail-label flex-1 whitespace-nowrap">{l.label}</span>
            {l.badge ? (
              <span className="rail-label mr-1.5 min-w-6 rounded-full bg-danger px-1.5 text-center text-xs font-bold tabular-nums text-white">
                {l.badge}
                <span className="sr-only"> {copy.badge}</span>
              </span>
            ) : null}
          </Link>
          {l.subs?.length ? subsToggle(l, open, "rail-hide absolute top-1/2 right-1.5 size-8 -translate-y-1/2") : null}
        </div>
        {open && l.subs && (
          // Folded to icons, each page is a dot under the item's icon; open, the dots get their names.
          <ul id={subsId(l)} className="mt-0.5 mb-1 flex flex-col">
            {l.subs.map((s, i) => (
              <li key={s.path}>
                <Link
                  href={`/klubb/${clubId}/${s.path}`}
                  onClick={(e) => press(e, `/klubb/${clubId}/${s.path}`)}
                  aria-current={i === sub ? "page" : undefined}
                  className={`flex min-h-9 items-center gap-3 overflow-hidden rounded-xl px-1.5 text-[13px] pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-primary-ink ${
                    i === sub ? "font-semibold text-primary-ink" : "text-muted hover:bg-surface-muted hover:text-foreground"
                  }`}
                >
                  <span aria-hidden="true" className="flex w-9 shrink-0 items-center justify-center">
                    <span className={`rounded-full ${i === sub ? "size-2 bg-primary" : "size-1.5 bg-current opacity-50"}`} />
                  </span>
                  <span className="rail-label truncate whitespace-nowrap">{s.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };
  const tile = (l: NavLink, current: boolean) => (
    <li key={l.item} className="min-w-0">
      <Link
        href={`/klubb/${clubId}/${l.path}`}
        onClick={(e) => press(e, `/klubb/${clubId}/${l.path}`)}
        aria-current={current ? "page" : undefined}
        className={`relative flex min-h-[3.5rem] flex-col items-center justify-center gap-0.5 rounded-2xl border px-1 py-1.5 text-center text-xs leading-tight font-medium focus-visible:outline-2 focus-visible:outline-primary-ink ${
          current
            ? "border-[var(--glass-edge)] bg-[linear-gradient(160deg,color-mix(in_srgb,var(--primary)_18%,var(--surface)),color-mix(in_srgb,var(--accent)_8%,var(--surface)))] font-semibold"
            : "border-transparent bg-surface-muted/60 hover:bg-surface-muted"
        }`}
      >
        <span className={`icon-tile size-6 ${current ? "" : "!text-muted"}`}>
          <Icon item={l.item} />
        </span>
        <span className="line-clamp-2 w-full [overflow-wrap:anywhere]">{l.label}</span>
        {l.badge ? (
          <span className="absolute top-1 right-1 min-w-5 rounded-full bg-danger px-1 text-center text-[0.6875rem] font-bold tabular-nums text-white">
            {l.badge}
            <span className="sr-only"> {copy.badge}</span>
          </span>
        ) : null}
      </Link>
    </li>
  );
  const list = tiles ? "grid grid-cols-3 gap-1.5" : "relative z-[1] flex flex-col gap-0.5";
  const heading = (text: string) => (
    <p className={`rail-label ${tiles ? "mt-3" : "mt-5"} mb-1 px-3 text-xs font-medium whitespace-nowrap text-muted`}>{text}</p>
  );
  const moreOpen = groups.more.some((l) => isCurrent(l.path, l.also));

  return (
    <nav aria-label={copy.label} className="relative isolate flex flex-1 flex-col">
      {/* One marking that glides from the old page's button to the new one. */}
      {!tiles && (
        <SlidingMarker
          id="side-menu"
          watch={`${pending ?? pathname}|${String(openItem)}`}
          className="pointer-events-none absolute top-0 left-0 z-0 rounded-2xl border border-[var(--glass-edge)] bg-[linear-gradient(100deg,color-mix(in_srgb,var(--primary)_16%,var(--surface)),color-mix(in_srgb,var(--accent)_7%,var(--surface)))]"
        />
      )}
      {groups.sections.map((section, i) => (
        <div key={`${i}-${section.name}`} className="contents">
          {section.name ? heading(section.name) : i > 0 ? <div aria-hidden="true" className={tiles ? "mt-3" : "mt-5"} /> : null}
          <ul className={list}>{section.links.map(link)}</ul>
        </div>
      ))}
      {groups.more.length > 0 && (
        <details open={moreOpen} className={`${tiles ? "mt-2" : "mt-5"} [&_summary::-webkit-details-marker]:hidden`}>
          <summary className="relative flex min-h-11 cursor-pointer list-none items-center justify-between overflow-hidden rounded-lg px-3 text-xs font-medium whitespace-nowrap text-muted hover:bg-surface-muted">
            {/* Folded to icons: three dots in the icon column instead of the words. */}
            <span aria-hidden="true" className="rail-dot absolute inset-y-0 left-1.5 flex w-9 items-center justify-center text-base tracking-widest">
              ···
            </span>
            <span className="rail-label">{copy.more}</span>
            <span aria-hidden="true" className="rail-label">
              ▾
            </span>
          </summary>
          <ul className={list}>{groups.more.map(link)}</ul>
        </details>
      )}
      {/* Only on a phone, where the drawer also stands in for the top bar. */}
      {footer && <div className={`${tiles ? "mt-3 pt-2" : "mt-6 pt-4"} border-t border-border sm:hidden`}>{footer}</div>}
      {(copy.person || copy.role) && (
        <div className={`mt-auto flex items-center gap-3 overflow-hidden border-t border-border px-1.5 ${tiles ? "pt-2" : "pt-4"}`}>
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-sm font-bold text-primary-ink"
          >
            {initials(copy.person ?? copy.role ?? "")}
          </span>
          <span className="rail-label min-w-0 whitespace-nowrap">
            {copy.person && <span className="block truncate text-sm font-semibold">{copy.person}</span>}
            {copy.role && <span className="block truncate text-xs text-muted">{copy.role}</span>}
          </span>
        </div>
      )}
    </nav>
  );
}

/** "Anna Berg" → "AB"; an e-mail gives its first letter. */
function initials(text: string) {
  const words = text.split("@")[0].split(/[\s.]+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0]?.[0] ?? "")).toLocaleUpperCase("sv");
}

/**
 * On small screens the same menu opens from a button in the top bar. On a
 * phone there is no top bar: the button sits left of the page's heading, and
 * the drawer also holds what the bar has on bigger screens (`header` on top:
 * club, team and season; `footer` below the pages: settings and account).
 */
export function MobileMenu({
  groups,
  copy,
  header,
  footer,
  pastSeason,
}: {
  groups: NavGroups;
  copy: NavCopy;
  header?: ReactNode;
  footer?: ReactNode;
  /** While a closed season is open: its year, shown on the button. */
  pastSeason?: { label: string; spoken: string };
}) {
  // The Meny button opens the whole menu (TJ, 2026-12-31). Whoever chooses
  // "Smal meny först" gets first a narrow bar of symbols for moving quickly
  // between the pages; its arrow opens the whole menu (TJ, 2026-12-24).
  const phoneMenu = usePhoneMenu();
  const [mode, setMode] = useState<"closed" | "quick" | "full">("closed");
  const open = mode === "full";
  const setOpen = (o: boolean) => setMode(o ? "full" : "closed");
  const quick = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const all = groups.sections.flatMap((section) => section.links);
  const badge = all.reduce((sum, l) => sum + (l.badge ?? 0), 0);
  const current = useCurrent();

  // Close after following a link.
  const [shownFor, setShownFor] = useState(pathname);
  if (shownFor !== pathname) {
    setShownFor(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (mode !== "quick") return;
    quick.current?.querySelector<HTMLElement>("a[aria-current], a")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMode("closed");
        button.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mode]);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {/* In the iPhone app: these pages become its tabs and its "Mer" list. */}
      <AppMenuBridge groups={groups} />
      <button
        ref={button}
        type="button"
        aria-expanded={mode !== "closed"}
        aria-controls="club-menu"
        onClick={() => setMode(phoneMenu === "quick" ? "quick" : "full")}
        className="glass relative inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink max-sm:size-11 max-sm:justify-center max-sm:px-0"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
        </svg>
        <span className="max-sm:sr-only">{copy.open}</span>
        {badge > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-danger px-1 text-center text-xs font-bold text-white">
            {badge}
            <span className="sr-only"> {copy.badge}</span>
          </span>
        )}
        {pastSeason && (
          <span
            data-testid="menu-past-season"
            className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300 bg-amber-100 px-1.5 text-[0.6875rem] leading-4 font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-950 dark:text-amber-200"
          >
            <span aria-hidden="true">{pastSeason.label}</span>
            <span className="sr-only">{pastSeason.spoken}</span>
          </span>
        )}
      </button>
      {mode === "quick" && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="fade-in absolute inset-0 bg-black/25"
            onClick={() => setMode("closed")}
          />
          <div
            ref={quick}
            id="club-menu"
            role="dialog"
            aria-modal="true"
            aria-label={copy.quick}
            className="sheet-in absolute top-2 bottom-2 left-2 flex w-[4.75rem] flex-col items-start rounded-[1.25rem] border border-border bg-surface py-3 pl-2 shadow-xl"
          >
            <MetalSymbol className="mb-1 ml-[0.4rem] h-8 w-[2.1rem] shrink-0" scale={1} speed={0.5} intro={false} />
            {copy.report && <MenuReportButton label={copy.report} onClick={() => setMode("closed")} className="mb-2 ml-[0.15rem]" />}
            <nav aria-label={copy.quick} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain">
              {all.map((l) => (
                <QuickLink key={l.item} link={l} copy={copy} nav={current} />
              ))}
            </nav>
            {/* The whole menu: just a small arrow on the bar's right edge that blinks softly. */}
            <button
              type="button"
              aria-label={copy.fullMenu}
              onClick={() => setMode("full")}
              className="absolute top-1/2 right-0 flex h-11 w-6 -translate-y-1/2 items-center justify-center rounded-lg text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="quick-more size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {open && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="fade-in absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <div
            ref={panel}
            id="club-menu"
            role="dialog"
            aria-modal="true"
            aria-label={copy.label}
            className="sheet-in absolute top-2 left-2 flex max-h-[calc(100%-1rem)] w-80 max-w-[calc(100vw-1rem)] flex-col overflow-y-auto overscroll-contain rounded-[1.25rem] border border-border bg-surface p-3 shadow-xl"
          >
            {/* The logo and a round close button on one row; the club, team and season get their own full row below, so no name is squeezed. */}
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1">
                <MetalSymbol className="ml-1 h-8 w-[2.1rem] shrink-0" scale={1} speed={0.5} intro={false} />
                {copy.report && <MenuReportButton label={copy.report} onClick={() => setOpen(false)} />}
              </span>
              <button
                type="button"
                aria-label={copy.close}
                onClick={() => {
                  setOpen(false);
                  button.current?.focus();
                }}
                className="inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            {header && (
              <div className="mb-2 rounded-2xl bg-surface-muted/60 px-1 sm:hidden [&_[data-testid=club-badge]]:justify-between">
                {header}
              </div>
            )}
            <SideMenu
              groups={groups}
              copy={copy}
              tiles
              footer={
                footer && (
                  // A press on Redigera texter, Mörkt läge or a link closes the drawer, so the page shows the result.
                  <div
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a, button:not([type=submit])")) setOpen(false);
                    }}
                  >
                    {footer}
                  </div>
                )
              }
            />
          </div>
        </div>
      )}
    </>
  );
}

/** One page in the quick bar: its symbol only, the name for screen readers and on a long press. */
function QuickLink({ link: l, copy, nav }: { link: NavLink; copy: NavCopy; nav: ReturnType<typeof useCurrent> }) {
  const { clubId, isCurrent, press } = nav;
  const current = isCurrent(l.path, l.also);
  return (
    <Link
      href={`/klubb/${clubId}/${l.path}`}
      onClick={(e) => press(e, `/klubb/${clubId}/${l.path}`)}
      aria-current={current ? "page" : undefined}
      aria-label={l.badge ? `${l.label}, ${l.badge} ${copy.badge}` : l.label}
      title={l.label}
      className={`relative flex size-12 shrink-0 items-center justify-center rounded-2xl border focus-visible:outline-2 focus-visible:outline-primary-ink ${
        current
          ? "border-[var(--glass-edge)] bg-[linear-gradient(160deg,color-mix(in_srgb,var(--primary)_18%,var(--surface)),color-mix(in_srgb,var(--accent)_8%,var(--surface)))]"
          : "border-transparent hover:bg-surface-muted"
      }`}
    >
      <span aria-hidden="true" className={`icon-tile size-9 ${current ? "" : "!text-muted"}`}>
        <Icon item={l.item} />
      </span>
      {l.badge ? <span aria-hidden="true" className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-danger ring-2 ring-surface" /> : null}
    </Link>
  );
}

const LEAVE_MS = 150;
const FADE_MS = 220;
const PILL_FADE_MS = 320;

/**
 * How the menu's glass looks (TJ, 2026-12-28): no bending of the page at the
 * edge (it pulled the text below into the glass), well frosted so whatever lies
 * behind is only colour, and lightly tinted so the club's background shows through.
 */
const GLASS_LOOK = {
  refraction: 0,
  depth: 12,
  frost: 22,
  saturation: 1.6,
  brightness: 0.88,
  shine: 0.9,
  adaptive: false,
  interactive: false,
  intro: false,
} as const;

/**
 * The glass's colour: the club's glow colour mixed with the text colour, so it
 * is a little darker than the page and in the club's colours, in light and
 * dark mode alike. Read when the glass is put in, so a change of mode counts.
 */
function glassTint() {
  const probe = document.createElement("span");
  // Light mode: towards the dark text colour; dark mode: towards the dark background.
  const base = document.documentElement.dataset.theme === "dark" ? "var(--background)" : "var(--foreground)";
  probe.style.color = `color-mix(in srgb, var(--glow-1) 45%, ${base})`;
  probe.style.display = "none";
  document.body.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color || "auto";
}

/**
 * The menu as a clean row of icons in the middle of the top bar (TJ,
 * 2026-12-28), for those who choose "Meny överst". Only the icons show; with
 * the mouse on one, its name and its pages fold down below it, and stay while
 * the mouse is on the icon or on that list. Once it leaves, only the icons are
 * left. Keyboard focus opens it the same way and Escape closes it; on a touch
 * screen the first press opens it and the next follows a link.
 */
export function TopMenu({ groups, copy }: { groups: NavGroups; copy: NavCopy }) {
  const { clubId, isCurrent, pending, press } = useCurrent();
  const pathname = usePathname();
  const search = useSearchParams();
  const [open, setOpen] = useState<string | null>(null);
  // The list that was just closed stays a moment while it fades out (TJ, 2026-12-28: nothing pops in or out).
  const [leaving, setLeaving] = useState<string | null>(null);
  const [lastOpen, setLastOpen] = useState<string | null>(null);
  if (lastOpen !== open) {
    setLastOpen(open);
    setLeaving(lastOpen);
  }
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), FADE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const swallowClick = useRef(false);
  const nav = useRef<HTMLElement>(null);
  // The glass is only in the page while the mouse or the keyboard is in the
  // menu (and while it fades out after), so it costs nothing the rest of the time.
  // It sees the page's content, not the moving background (that would make it
  // redraw on every frame); its tint carries the background's colour instead.
  const [active, setActive] = useState(false);
  const [backdrop] = useState<{ current: HTMLElement | null }>(() => ({
    current: typeof document === "undefined" ? null : document.querySelector<HTMLElement>(".club-page"),
  }));
  const [glassOn, setGlassOn] = useState(false);
  const navLeave = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [tint, setTint] = useState("auto");
  if (active && !glassOn) {
    setGlassOn(true);
    setTint(glassTint());
  }
  useEffect(() => {
    if (active || !glassOn) return;
    const timer = setTimeout(() => setGlassOn(false), PILL_FADE_MS);
    return () => clearTimeout(timer);
  }, [active, glassOn]);

  // A new page folds the list away again.
  const [openFor, setOpenFor] = useState(pathname);
  if (openFor !== pathname) {
    setOpenFor(pathname);
    setOpen(null);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const item = nav.current?.querySelector<HTMLElement>(`[data-top-item="${open}"] > a`);
      setOpen(null);
      item?.focus();
    };
    // A touch outside the menu closes it.
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && !nav.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const subIndex = (l: NavLink) => {
    if (!l.subs) return null;
    const [path, query] = pending ? pending.split("?") : [pathname, search?.toString()];
    return currentSubPage(l.subs, `/klubb/${clubId}`, path, new URLSearchParams(query ?? ""));
  };

  const enter = (key: string) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(leaveTimer.current);
    setOpen(key);
  };
  const closeNow = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(leaveTimer.current);
    setOpen(null);
  };
  const leave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => setOpen(null), LEAVE_MS);
  };
  const touchFirst = (key: string) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" && open !== key) {
      swallowClick.current = true;
      setOpen(key);
    }
  };

  /** One icon and the list that folds down under it. */
  const entry = (key: string, button: ReactNode, list: ReactNode) => {
    const hasList = list != null;
    const shown = hasList && open === key;
    const fading = !shown && leaving === key;
    return (
      <li
        key={key}
        data-top-item={key}
        className="relative"
        onPointerEnter={hasList ? enter(key) : closeNow}
        onPointerLeave={leave}
        onPointerDown={hasList ? touchFirst(key) : undefined}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            swallowClick.current = false;
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onFocus={(e) => {
          if (e.target.matches(":focus-visible")) setOpen(hasList ? key : null);
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen((o) => (o === key ? null : o));
        }}
      >
        {button}
        {/* pt-2 is a bridge: the mouse moves from the icon down to the list without leaving. */}
        {/* Only in the page while open, so its names never stand beside the page's own. */}
        {(shown || fading) && (
          <div
            data-open={shown ? "" : undefined}
            data-leaving={fading ? "" : undefined}
            aria-hidden={fading || undefined}
            className="top-menu-drop absolute top-full left-1/2 z-50 -translate-x-1/2 pt-2.5"
          >
            {/* React Bits GlassSurface (TJ, 2026-12-28): the list lies on a pane of frosted glass. */}
            <div className="relative isolate min-w-48">
              <GlassSurface {...GLASS_LOOK} backdrop={backdrop} tint={tint} width="100%" height="100%" borderRadius={18} tintOpacity={0.24} shadow={0.7} className="!absolute inset-0" />
              <div className="relative p-1.5">{list}</div>
            </div>
          </div>
        )}
      </li>
    );
  };

  const subLink = (href: string, label: string, active: boolean, lead?: ReactNode) => (
    <li key={href}>
      <Link
        href={href}
        onClick={(e) => press(e, href)}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13px] whitespace-nowrap pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-primary-ink ${
          active ? "font-semibold text-primary-ink" : "text-muted hover:bg-surface-muted hover:text-foreground"
        }`}
      >
        {lead ?? <span aria-hidden="true" className={`rounded-full ${active ? "size-2 bg-primary" : "size-1.5 bg-current opacity-50"}`} />}
        {label}
      </Link>
    </li>
  );

  const iconButton = (l: NavLink, current: boolean, sub: number | null) => (
    <Link
      href={`/klubb/${clubId}/${l.path}`}
      onClick={(e) => press(e, `/klubb/${clubId}/${l.path}`)}
      aria-current={current ? (sub !== null ? "true" : "page") : undefined}
      data-marker-active={current ? "" : undefined}
      className={`menu-link relative z-[1] flex size-11 items-center justify-center rounded-2xl border focus-visible:outline-2 focus-visible:outline-primary-ink ${
        current
          ? "border-[var(--glass-edge)] bg-[linear-gradient(160deg,color-mix(in_srgb,var(--primary)_18%,var(--surface)),color-mix(in_srgb,var(--accent)_8%,var(--surface)))]"
          : "border-transparent hover:bg-surface-muted/70"
      }`}
    >
      <span aria-hidden="true" className={`icon-tile relative size-9 ${current ? "" : "!text-muted"}`}>
        <Icon item={l.item} />
        {l.badge ? <span className="absolute top-1 right-1 size-2.5 rounded-full bg-danger ring-2 ring-surface" /> : null}
      </span>
      {/* The name as text, not aria-label: the row is in the page (hidden) also when the menu sits on the left. */}
      <span className="sr-only">{l.badge ? `${l.label}, ${l.badge} ${copy.badge}` : l.label}</span>
    </Link>
  );

  const item = (l: NavLink) => {
    const current = isCurrent(l.path, l.also);
    const sub = subIndex(l);
    // Only the sub-pages fold down; the icon itself says what the item is (TJ, 2026-12-29).
    // An item without sub-pages (Hem) opens no list at all.
    const list = l.subs?.length ? (
      <ul className="flex flex-col">
        {l.subs.map((s, i) => subLink(`/klubb/${clubId}/${s.path}`, s.label, current && i === sub))}
      </ul>
    ) : null;
    return entry(l.item, iconButton(l, current, sub), list);
  };

  const moreCurrent = groups.more.some((l) => isCurrent(l.path, l.also));
  const more =
    groups.more.length > 0 &&
    entry(
      "more",
      <button
        type="button"
        aria-expanded={open === "more"}
        aria-controls={open === "more" ? "top-menu-more" : undefined}
        onClick={() => setOpen((o) => (o === "more" ? null : "more"))}
        data-marker-active={moreCurrent ? "" : undefined}
        className="menu-link relative z-[1] flex size-11 items-center justify-center rounded-2xl border border-transparent text-base tracking-widest text-muted hover:bg-surface-muted/70 focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        <span aria-hidden="true">···</span>
        <span className="sr-only">{copy.more}</span>
      </button>,
      <div id="top-menu-more">
        <ul className="flex flex-col">
          {groups.more.map((l) =>
            subLink(
              `/klubb/${clubId}/${l.path}`,
              l.label,
              isCurrent(l.path, l.also),
              <span aria-hidden="true" className={`icon-tile size-7 ${isCurrent(l.path, l.also) ? "" : "!text-muted"}`}>
                <Icon item={l.item} />
              </span>,
            ),
          )}
        </ul>
      </div>,
    );

  return (
    <nav
      ref={nav}
      aria-label={copy.label}
      className="relative"
      onPointerEnter={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(navLeave.current);
        setActive(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "mouse") return;
        clearTimeout(navLeave.current);
        navLeave.current = setTimeout(() => setActive(false), LEAVE_MS);
      }}
      onFocus={() => setActive(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setActive(false);
      }}
    >
      <div className="relative isolate px-1.5 py-1">
        {/* The row of icons lies on frosted glass (React Bits GlassSurface, TJ 2026-12-28), only while the mouse or focus is in the menu. */}
        {glassOn && (
          <div data-leaving={active ? undefined : ""} className="top-menu-pill pointer-events-none absolute inset-0">
            <GlassSurface {...GLASS_LOOK} backdrop={backdrop} tint={tint} width="100%" height="100%" borderRadius={999} tintOpacity={0.16} shadow={0.4} />
          </div>
        )}
        {/* One marking that glides from the old page's icon to the new one. */}
        <SlidingMarker
          id="top-menu"
          watch={pending ?? pathname}
          className="pointer-events-none absolute top-0 left-0 z-0 rounded-2xl border border-[var(--glass-edge)] bg-[linear-gradient(160deg,color-mix(in_srgb,var(--primary)_18%,var(--surface)),color-mix(in_srgb,var(--accent)_8%,var(--surface)))]"
        />
          <ul className="relative flex items-center gap-0.5">
        {groups.sections.map((section, i) => (
          <li key={`${i}-${section.name}`} className="contents">
            {/* The member's headings (Anpassa menyn) become thin lines between the groups. */}
            {i > 0 && <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-border" />}
            <ul className="contents">
              {section.links.map(item)}
            </ul>
          </li>
        ))}
        {more && (
          <li className="contents">
            <span aria-hidden="true" className="mx-1.5 h-6 w-px bg-border" />
            <ul className="contents">{more}</ul>
          </li>
        )}
          </ul>
      </div>
    </nav>
  );
}
