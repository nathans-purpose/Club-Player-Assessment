// Anpassa menyn (TJ, 2026-12-26): every member may order the side menu as
// they like and sort its items under headings of their own, or have them all
// together under none. The role's menu decides WHICH items there are; the
// member's layout only decides their order and grouping. Saved per person and
// club; until a person changes it, the menu is as before (the daily pages,
// then "Klubben").

import { CLUB_ITEMS, MENU_ITEMS, type MenuItem } from "./menu";

/** One heading with its items. An empty name means no heading (the top of the menu). */
export type MenuSection = { name: string; items: MenuItem[] };

export const MAX_SECTIONS = 10;
export const MAX_SECTION_NAME = 30;

const isMenuItem = (v: unknown): v is MenuItem => typeof v === "string" && (MENU_ITEMS as readonly string[]).includes(v);

/** Today's menu: the daily pages without a heading, then the club's own under "Klubben". */
export function standardSections(items: readonly MenuItem[], clubName: string): MenuSection[] {
  return [
    { name: "", items: items.filter((i) => !CLUB_ITEMS.includes(i)) },
    { name: clubName, items: items.filter((i) => CLUB_ITEMS.includes(i)) },
  ];
}

/**
 * A saved layout as it can be trusted: known items once each, short names,
 * at most ten headings. Null when it is not a layout at all.
 */
export function cleanSections(raw: unknown): MenuSection[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const seen = new Set<MenuItem>();
  const out: MenuSection[] = [];
  for (const s of raw.slice(0, MAX_SECTIONS)) {
    if (!s || typeof s !== "object") return null;
    const { name, items } = s as { name?: unknown; items?: unknown };
    if (typeof name !== "string" || !Array.isArray(items)) return null;
    const clean: MenuItem[] = [];
    for (const i of items) {
      if (!isMenuItem(i) || seen.has(i)) continue;
      seen.add(i);
      clean.push(i);
    }
    out.push({ name: name.replace(/\s+/g, " ").trim().slice(0, MAX_SECTION_NAME), items: clean });
  }
  return out;
}

/**
 * The menu as the member sees it: their layout with only the items their role
 * has. An item they have not placed yet (a part the club just turned on, a
 * new role) comes where it would stand in the standard menu: under "Klubben"
 * if that heading is still there, otherwise in the first part. Empty headings
 * are left out.
 */
export function arrangeMenu(
  items: readonly MenuItem[],
  layout: MenuSection[] | null,
  clubName: string,
  /** Anpassa menyn shows a heading the member made even before it has items. */
  keepEmpty = false,
): MenuSection[] {
  const standard = standardSections(items, clubName);
  if (!layout) return standard.filter((s) => s.items.length > 0);
  const has = new Set(items);
  const sections = layout.map((s) => ({ name: s.name, items: s.items.filter((i) => has.has(i)) }));
  const placed = new Set(sections.flatMap((s) => s.items));
  const missing = items.filter((i) => !placed.has(i));
  if (missing.length) {
    if (sections.length === 0) sections.push({ name: "", items: [] });
    const clubSection = sections.find((s) => s.name === clubName);
    for (const item of missing) {
      const target = CLUB_ITEMS.includes(item) && clubSection ? clubSection : sections[0];
      // Beside the item it follows in the standard order, when that one is in the same part.
      const order = MENU_ITEMS.indexOf(item);
      const at = target.items.findIndex((i) => MENU_ITEMS.indexOf(i) > order);
      target.items.splice(at < 0 ? target.items.length : at, 0, item);
    }
  }
  return sections.filter((s) => s.items.length > 0 || (keepEmpty && s.name));
}

/**
 * The pages the member has hidden from their menu (TJ, 2026-12-26): hidden,
 * not removed, so they can be shown again and are still reached from Hem and
 * links. Hem itself can't be hidden: it is the way back.
 */
export function cleanHidden(raw: unknown): MenuItem[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((i): i is MenuItem => isMenuItem(i) && i !== "home"))];
}

/** The menu without the hidden pages; a heading left with nothing is not shown. */
export function withoutHidden(sections: MenuSection[], hidden: readonly MenuItem[]): MenuSection[] {
  const off = new Set(hidden);
  return sections.map((s) => ({ ...s, items: s.items.filter((i) => !off.has(i)) })).filter((s) => s.items.length > 0);
}

/** Whether two layouts are the same, so "Återställ" can tell there is nothing to undo. */
export function sameSections(a: readonly MenuSection[], b: readonly MenuSection[]): boolean {
  const strip = (x: readonly MenuSection[]) => x.filter((s) => s.items.length > 0 || s.name);
  const [x, y] = [strip(a), strip(b)];
  return x.length === y.length && x.every((s, i) => s.name === y[i].name && s.items.join() === y[i].items.join());
}
