// Meddelanden (TJ, 2026-12-28): a message can name a player with @ and a page
// with #. In the stored text they are links: @[Adam Berg](p:<player id>) and
// #[Laguppställning](s:taktik). Each reader only gets a working link when they
// may open it themselves; otherwise the name shows as plain text.

import { MENU_ITEMS, MENU_LABELS, MENU_PATHS, MENU_SUBPAGES, type MenuItem } from "@/lib/navigation/menu";

export type MentionPlayer = { id: string; name: string; number?: string | null; team?: string | null };
export type MentionPage = { path: string; label: string; /** The menu item it sits under, e.g. "Taktik". */ parent: string | null };

/**
 * Something sent along with a message: a training plan, or a tactic (its
 * lineup or one situation on the board) (TJ, 2026-12-28); a match, a player's
 * assessment or an opponent report (TJ, 2026-12-29).
 */
export const ATTACHMENT_TYPES = ["plan", "tactic", "match", "assessment", "opponent"] as const;
export type AttachmentType = (typeof ATTACHMENT_TYPES)[number];
const isAttachmentType = (s: string): s is AttachmentType => (ATTACHMENT_TYPES as readonly string[]).includes(s);
export type AttachmentRef = { type: AttachmentType; id: string; /** A situation on the tactics board. */ sub?: string | null };

export type Segment =
  | { kind: "text"; text: string }
  | { kind: "player"; id: string; name: string }
  | { kind: "page"; path: string; label: string }
  | ({ kind: "attachment"; label: string } & AttachmentRef)
  /** A förfrågan (TJ, 2026-12-29): who does what by when lives in message_requests; the text keeps what was asked. */
  | { kind: "request"; id: string; task: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A page path inside the club: letters, digits, dashes and slashes, maybe one simple query. */
const PAGE_PATH = /^[a-z0-9-]+(\/[a-z0-9-]+)*(\?[a-z]+=[a-z0-9-]+)?$/;
const TOKEN = /([@#!?])\[([^\]\n]{1,200})\]\((p|s|plan|tactic|match|assessment|opponent|req):([^)\s]{1,120})\)/g;
const SUB = /^[A-Za-z0-9_-]{1,40}$/;

/** Square brackets and parentheses would break a link, so they leave the shown name. */
const clean = (s: string) => s.replace(/[[\]()\n]/g, "").trim();

export const playerToken = (p: { id: string; name: string }) => `@[${clean(p.name)}](p:${p.id})`;
export const pageToken = (p: { path: string; label: string }) => `#[${clean(p.label)}](s:${p.path})`;
export const attachmentToken = (a: AttachmentRef & { label: string }) =>
  `![${clean(a.label)}](${a.type}:${a.id}${a.sub ? `/${a.sub}` : ""})`;
export const requestToken = (r: { id: string; task: string }) => `?[${clean(r.task).slice(0, 200)}](req:${r.id})`;
export const attachmentKey = (a: AttachmentRef) => `${a.type}:${a.id}${a.sub ? `/${a.sub}` : ""}`;

/** "plan:<id>", "match:<id>" or "tactic:<id>/<situation>" from an address (?bifoga=…), or null. */
export function parseAttachmentKey(key: string): AttachmentRef | null {
  const m = /^([a-z]+):([0-9a-f-]{36})(?:\/([A-Za-z0-9_-]{1,40}))?$/i.exec(key);
  if (!m || !isAttachmentType(m[1]) || !UUID.test(m[2]) || (m[1] !== "tactic" && m[3])) return null;
  return { type: m[1] as AttachmentType, id: m[2].toLowerCase(), sub: m[3] ?? null };
}

/** The stored text split into plain text, players and pages. Anything odd stays plain text. */
export function parseBody(body: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of body.matchAll(TOKEN)) {
    const [whole, sign, label, kind, target] = m;
    let seg: Segment | null = null;
    if (label.length > 80 && sign !== "?") continue;
    if (sign === "@" && kind === "p" && UUID.test(target)) seg = { kind: "player", id: target.toLowerCase(), name: label };
    else if (sign === "?" && kind === "req" && UUID.test(target)) seg = { kind: "request", id: target.toLowerCase(), task: label };
    else if (sign === "#" && kind === "s" && PAGE_PATH.test(target)) seg = { kind: "page", path: target, label };
    else if (sign === "!" && isAttachmentType(kind)) {
      const [id, sub, ...rest] = target.split("/");
      if (UUID.test(id) && !rest.length && (sub === undefined || (kind === "tactic" && SUB.test(sub)))) {
        seg = { kind: "attachment", type: kind, id: id.toLowerCase(), sub: sub ?? null, label };
      }
    }
    if (!seg) continue;
    if (m.index > last) out.push({ kind: "text", text: body.slice(last, m.index) });
    out.push(seg);
    last = m.index + whole.length;
  }
  if (last < body.length) out.push({ kind: "text", text: body.slice(last) });
  return out;
}

/** The text as a person reads it, links shown as @Name and #Page: for previews in the list. */
export function plainText(body: string): string {
  return parseBody(body)
    .map((s) =>
      s.kind === "text"
        ? s.text
        : s.kind === "player"
          ? `@${s.name}`
          : s.kind === "page"
            ? `#${s.label}`
            : s.kind === "request"
              ? `Förfrågan: ${s.task}`
              : `📎 ${s.label}`,
    )
    .join("")
    .trim();
}

const fold = (s: string) =>
  s
    .toLocaleLowerCase("sv")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/**
 * Players whose first name, last name (or any part of the name) begins with
 * what is typed after @ (TJ: "A" gives both Filip Antonsson and Anton
 * Patriksson). Two words narrow it: "an pa" gives Anton Patriksson.
 */
export function matchPlayers(players: readonly MentionPlayer[], query: string, limit = 8): MentionPlayer[] {
  // Å, Ä and Ö are letters of their own in a name: "A" doesn't give Åberg.
  const fold = (s: string) => s.toLocaleLowerCase("sv");
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits = players.filter((p) => {
    const parts = fold(p.name).split(/[\s-]+/).filter(Boolean);
    return words.every((w) => parts.some((part) => part.startsWith(w))) || fold(p.name).startsWith(words.join(" "));
  });
  // First names that match come first, then the rest by name.
  const firstHit = (p: MentionPlayer) => (fold(p.name).startsWith(words[0]) ? 0 : 1);
  return hits.sort((a, b) => firstHit(a) - firstHit(b) || a.name.localeCompare(b.name, "sv")).slice(0, limit);
}

/** Pages whose name (or its menu item's name) begins with what is typed after #; spaces don't count ("#laguppst"). */
export function matchPages(pages: readonly MentionPage[], query: string, limit = 8): MentionPage[] {
  const q = fold(query).replace(/[\s_-]+/g, "");
  if (!q) return pages.slice(0, limit);
  const squash = (s: string) => fold(s).replace(/[\s_-]+/g, "");
  const words = (s: string) => fold(s).split(/\s+/);
  const score = (p: MentionPage) =>
    squash(p.label).startsWith(q) ? 0 : words(p.label).some((w) => w.startsWith(q)) ? 1 : p.parent && squash(p.parent).startsWith(q) ? 2 : -1;
  return pages
    .map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s)
    .map((x) => x.p)
    .slice(0, limit);
}

/**
 * The pages a person can point to with #: every menu item they have and the
 * pages under it, named as in the menu. Hem and Meddelanden are left out.
 */
export function mentionPages(items: readonly MenuItem[], label: (key: string, fallback: string) => string = (_k, f) => f): MentionPage[] {
  const out: MentionPage[] = [];
  const seen = new Set<string>();
  const add = (p: MentionPage) => {
    if (seen.has(p.path)) return;
    seen.add(p.path);
    out.push(p);
  };
  for (const item of MENU_ITEMS) {
    if (!items.includes(item) || item === "home" || item === "messages") continue;
    const name = label(`nav.menu.${item}`, MENU_LABELS[item]);
    const subs = MENU_SUBPAGES[item] ?? [];
    // An item whose first page has its own name ("Laguppställning") is named by that page.
    if (!subs.length) add({ path: MENU_PATHS[item], label: name, parent: null });
    for (const sub of subs) add({ path: sub.path, label: label(sub.key, sub.label), parent: name });
  }
  return out;
}

/** What is being typed after @ or # right before the caret, or null. */
export function activeTrigger(text: string, caret: number): { sign: "@" | "#"; query: string; start: number } | null {
  const before = text.slice(0, caret);
  const m = /(^|[\s(])([@#])([^\s@#[\]()]*(?: [^\s@#[\]()]*)?)$/.exec(before);
  if (!m) return null;
  const sign = m[2] as "@" | "#";
  const query = m[3];
  // A page name has no second word worth waiting for; a player's can ("@anton pa").
  if (sign === "#" && query.includes(" ")) return null;
  if (query.length > 30) return null;
  return { sign, query, start: before.length - query.length - 1 };
}

export type Picked = { shown: string; token: string };

/**
 * Turns what was written into the text that is stored: the names picked from
 * the list become links, and so do the ones written out in full that fit
 * exactly one player (@Adam when there is one Adam) or one page
 * (#laguppställning).
 */
export function encodeBody(text: string, picked: readonly Picked[], players: readonly MentionPlayer[], pages: readonly MentionPage[]): string {
  // Strip anything that already looks like a stored link, so no one can write their own.
  let body = text.replace(TOKEN, (_w, sign: string, label: string) => `${sign === "!" || sign === "?" ? "" : sign}${label}`);
  const placeholders: string[] = [];
  const hold = (token: string) => {
    placeholders.push(token);
    return `\u0000${placeholders.length - 1}\u0000`;
  };
  // Longest first, so "@Adam Berg" wins over "@Adam".
  for (const p of [...picked].sort((a, b) => b.shown.length - a.shown.length)) {
    body = body.split(p.shown).join(hold(p.token));
  }
  body = body.replace(/(^|[\s(])@([\p{L}][\p{L}'-]*(?: [\p{L}][\p{L}'-]*)?)/gu, (whole, pre: string, name: string) => {
    // "@Adam Berg" first, then just "@Adam" with the next word left as text.
    const tryName = (n: string) => {
      const exact = players.filter((p) => fold(p.name) === fold(n));
      if (exact.length === 1) return exact[0];
      const first = players.filter((p) => fold(p.name.split(/\s+/)[0]) === fold(n));
      return first.length === 1 ? first[0] : null;
    };
    const full = tryName(name);
    if (full) return pre + hold(playerToken(full));
    const [one, rest] = name.split(" ");
    const single = rest !== undefined ? tryName(one) : null;
    return single ? `${pre}${hold(playerToken(single))} ${rest}` : whole;
  });
  body = body.replace(/(^|[\s(])#([\p{L}][\p{L}0-9-]*)/gu, (whole, pre: string, word: string) => {
    const q = fold(word);
    const hit = pages.filter((p) => fold(p.label).replace(/\s+/g, "") === q);
    return hit.length >= 1 ? pre + hold(pageToken(hit[0])) : whole;
  });
  return body.replace(/\u0000(\d+)\u0000/g, (_w, i: string) => placeholders[Number(i)]);
}
