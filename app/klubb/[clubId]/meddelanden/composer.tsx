"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import {
  activeTrigger,
  matchPages,
  matchPlayers,
  pageToken,
  playerToken,
  type MentionPage,
  type MentionPlayer,
  type Picked,
} from "@/lib/messages/tokens";
import type { Person } from "@/lib/messages/data";
import type { Attachable } from "@/lib/messages/attachments";
import { markRead, sendMessage, startThread } from "./actions";

const primary =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const quiet =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";
const field = "min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";

/** Opening a conversation marks it read; the menu's number follows on the next page. */
export function MarkRead({ clubId, threadId }: { clubId: string; threadId: string }) {
  const router = useRouter();
  useEffect(() => {
    void markRead(clubId, threadId).then(() => router.refresh());
  }, [clubId, threadId, router]);
  return null;
}

/** While a conversation is open and on screen, new messages come in by themselves. */
export function ThreadRefresh() {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20000);
    return () => window.clearInterval(id);
  }, [router]);
  return null;
}

type Option = { key: string; shown: string; token: string; label: string; detail: string | null };

/**
 * A text box where @ lists players and # lists pages (TJ, 2026-12-28). From
 * the first letter, every player whose first or last name begins with it
 * shows; pick one with the mouse, a press, or the arrows and Enter.
 */
function MentionBox({
  value,
  onChange,
  picked,
  onPick,
  players,
  pages,
  onSubmit,
  placeholder,
  rows = 2,
  label,
  extra,
}: {
  value: string;
  onChange: (v: string) => void;
  picked: Picked[];
  onPick: (p: Picked) => void;
  players: MentionPlayer[];
  pages: MentionPage[];
  onSubmit?: () => void;
  placeholder: string;
  rows?: number;
  label: string;
  /** More buttons beside @ and #: the paper clip. */
  extra?: ReactNode;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState<number | null>(null);
  // Where the caret goes once a picked name or sign is in the box: set before the browser paints, so a
  // letter typed right after a pick lands after the name instead of racing a later frame.
  const pendingCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const at = pendingCaret.current;
    const el = ref.current;
    if (at === null || !el) return;
    pendingCaret.current = null;
    el.focus();
    el.setSelectionRange(at, at);
  }, [value]);
  const trigger = activeTrigger(value, caret);
  const options: Option[] = useMemo(() => {
    if (!trigger) return [];
    if (trigger.sign === "@") {
      if (!trigger.query) return [];
      return matchPlayers(players, trigger.query).map((p) => ({
        key: p.id,
        shown: `@${p.name}`,
        token: playerToken(p),
        label: p.name,
        detail: [p.number ? `#${p.number}` : null, p.team].filter(Boolean).join(" · ") || null,
      }));
    }
    return matchPages(pages, trigger.query).map((p) => ({
      key: p.path,
      shown: `#${p.label}`,
      token: pageToken(p),
      label: p.label,
      detail: p.parent && p.parent !== p.label ? p.parent : null,
    }));
  }, [trigger?.sign, trigger?.query, players, pages]); // eslint-disable-line react-hooks/exhaustive-deps
  const showList = Boolean(trigger && options.length && closed !== trigger.start);
  const index = Math.min(active, Math.max(options.length - 1, 0));

  const pick = (o: Option) => {
    if (!trigger) return;
    const before = value.slice(0, trigger.start);
    const after = value.slice(caret).replace(/^\S*/, "");
    const insert = `${o.shown} `;
    const next = before + insert + after.replace(/^ /, "");
    onChange(next);
    if (!picked.some((p) => p.shown === o.shown && p.token === o.token)) onPick({ shown: o.shown, token: o.token });
    const at = before.length + insert.length;
    setCaret(at);
    setActive(0);
    pendingCaret.current = at;
  };

  const insertSign = (sign: "@" | "#") => {
    const el = ref.current;
    const at = el ? el.selectionStart : value.length;
    const pre = at > 0 && !/\s/.test(value[at - 1]) ? " " : "";
    const next = value.slice(0, at) + pre + sign + value.slice(at);
    onChange(next);
    const pos = at + pre.length + 1;
    setCaret(pos);
    setClosed(null);
    pendingCaret.current = pos;
  };

  return (
    <div className="relative flex min-w-0 flex-1 items-end gap-1.5 max-sm:flex-wrap">
      <div className="flex shrink-0 gap-1 max-sm:w-full">
        <button type="button" className={quiet} onClick={() => insertSign("@")} aria-label="Nämn en spelare" title="Nämn en spelare">
          @
        </button>
        <button type="button" className={quiet} onClick={() => insertSign("#")} aria-label="Länka till en sida" title="Länka till en sida">
          #
        </button>
        {extra}
      </div>
      <textarea
        ref={ref}
        value={value}
        rows={rows}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList ? `${listId}-${index}` : undefined}
        className={`${field} max-h-48 min-w-0 flex-1 resize-none py-2.5 leading-snug max-sm:basis-full`}
        data-testid="message-input"
        onChange={(e) => {
          onChange(e.target.value);
          setCaret(e.target.selectionStart);
          setActive(0);
          setClosed(null);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={(e) => {
          if (showList) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((index + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              pick(options[index]);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              setClosed(trigger!.start);
              return;
            }
          }
          // Enter sends on a computer; Shift+Enter makes a new line. On a phone Enter is a new line.
          if (e.key === "Enter" && !e.shiftKey && onSubmit && window.matchMedia("(pointer: fine)").matches) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          data-overlay-popup
          aria-label={trigger?.sign === "@" ? "Spelare" : "Sidor"}
          className="glass absolute bottom-full left-0 z-20 mb-2 max-h-72 w-full max-w-sm overflow-y-auto rounded-2xl border border-border bg-surface p-1 shadow-lg"
          data-testid="mention-options"
        >
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === index}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm ${i === index ? "bg-primary/12" : "hover:bg-surface-muted"}`}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span aria-hidden className="w-4 text-center font-bold text-primary-ink">
                {trigger?.sign}
              </span>
              <span className="truncate font-semibold">{o.label}</span>
              {o.detail && <span className="ml-auto shrink-0 text-xs text-muted">{o.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Writing in an open conversation. */
export function Composer({
  clubId,
  threadId,
  players,
  pages,
  attachables,
}: {
  clubId: string;
  threadId: string;
  players: MentionPlayer[];
  pages: MentionPage[];
  attachables: Attachable[];
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [attached, setAttached] = useState<string[]>([]);
  const toggle = (key: string) => setAttached((all) => (all.includes(key) ? all.filter((k) => k !== key) : [...all, key]));
  const [picked, setPicked] = useState<Picked[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () => {
    if ((!text.trim() && !attached.length) || pending) return;
    start(async () => {
      const r = await sendMessage(clubId, threadId, { body: text, picked, attachments: attached });
      if (!r.ok) return setError(r.message);
      setText("");
      setPicked([]);
      setAttached([]);
      setError(null);
      router.refresh();
    });
  };
  return (
    <form
      className="border-t border-border p-2.5 sm:p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {error && (
        <p role="alert" className="mb-2 text-sm text-danger">
          {error}
        </p>
      )}
      <AttachedChips attachables={attachables} chosen={attached} onRemove={toggle} />
      <div className="flex items-end gap-1.5">
        <MentionBox
          value={text}
          onChange={setText}
          picked={picked}
          onPick={(p) => setPicked((all) => [...all, p])}
          players={players}
          pages={pages}
          onSubmit={send}
          extra={<AttachButton attachables={attachables} chosen={attached} onToggle={toggle} />}
          rows={1}
          label="Skriv ett meddelande"
          placeholder="Skriv … @ för spelare, # för sidor"
        />
        <button type="submit" className={primary} disabled={pending || (!text.trim() && !attached.length)} data-testid="message-send">
          Skicka
        </button>
      </div>
    </form>
  );
}

/** A new conversation: who it goes to, an optional subject, the first message. */
export function NewThread({
  clubId,
  people,
  players,
  pages,
  initialTo,
  backHref,
  attachables,
  initialAttached,
  replace = false,
}: {
  clubId: string;
  people: Person[];
  players: MentionPlayer[];
  pages: MentionPage[];
  initialTo: string[];
  backHref: string | null;
  attachables: Attachable[];
  /** Sent from a training plan or the tactics board ("Skicka"). */
  initialAttached: string[];
  /** In the layer over a page: change the address without a new history step, so closing goes back to the page. */
  replace?: boolean;
}) {
  const router = useRouter();
  const [to, setTo] = useState<string[]>(initialTo);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [attached, setAttached] = useState<string[]>(initialAttached);
  const toggle = (key: string) => setAttached((all) => (all.includes(key) ? all.filter((k) => k !== key) : [...all, key]));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byId = new Map(people.map((p) => [p.id, p]));
  const q = search.trim().toLocaleLowerCase("sv");
  const choices = people.filter(
    (p) => !to.includes(p.id) && (!q || p.name.toLocaleLowerCase("sv").split(/\s+/).some((w) => w.startsWith(q)) || p.role?.toLocaleLowerCase("sv").includes(q)),
  );

  const send = () => {
    if (pending) return;
    if (!to.length) return setError("Välj vem meddelandet ska till.");
    if (!text.trim() && !attached.length) return setError("Skriv något först.");
    start(async () => {
      const r = await startThread(clubId, { recipients: to, subject, body: text, picked, attachments: attached });
      if (!r.ok) return setError(r.message);
      const next = `/klubb/${clubId}/meddelanden?t=${r.threadId}`;
      if (replace) router.replace(next, { scroll: false });
      else router.push(next);
    });
  };

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div data-overlay-head className="flex items-center gap-2 border-b border-border px-3 py-2.5 max-sm:pl-14 sm:px-4">
        {backHref && (
          <Link
            href={backHref}
            replace={replace}
            prefetch={replace ? false : undefined}
            scroll={false}
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink lg:hidden"
            aria-label="Tillbaka till meddelandena"
          >
            ‹
          </Link>
        )}
        <h2 className="text-base font-bold">Nytt meddelande</h2>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-medium text-muted">Till</legend>
          {to.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" data-testid="message-to">
              {to.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary/15 pr-2 pl-3 text-sm font-semibold text-primary-ink hover:bg-primary/25"
                    onClick={() => setTo((all) => all.filter((x) => x !== id))}
                    aria-label={`Ta bort ${byId.get(id)?.name ?? ""}`}
                  >
                    {byId.get(id)?.name}
                    <span aria-hidden>×</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            type="search"
            className={field}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Sök namn eller roll"
            aria-label="Sök mottagare"
          />
          <ul className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2" data-testid="message-people">
            {choices.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border/70 px-3 text-left text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
                  onClick={() => {
                    setTo((all) => [...all, p.id]);
                    setSearch("");
                    setError(null);
                  }}
                >
                  <span className="truncate font-semibold">{p.name}</span>
                  {p.role && <span className="ml-auto truncate text-xs text-muted">{p.role}</span>}
                </button>
              </li>
            ))}
            {!choices.length && <li className="px-1 text-sm text-muted">{people.length ? "Ingen fler att välja." : "Ingen annan i klubben än."}</li>}
          </ul>
        </fieldset>
        <label className="flex flex-col gap-1 text-xs font-medium text-muted">
          Ämne
          <input className={field} value={subject} maxLength={80} onChange={(e) => setSubject(e.target.value)} placeholder="Valfritt" />
        </label>
      </div>
      <div className="border-t border-border p-2.5 sm:p-3">
        {error && (
          <p role="alert" className="mb-2 text-sm text-danger">
            {error}
          </p>
        )}
        <AttachedChips attachables={attachables} chosen={attached} onRemove={toggle} />
        <div className="flex items-end gap-1.5">
          <MentionBox
            value={text}
            onChange={setText}
            picked={picked}
            onPick={(p) => setPicked((all) => [...all, p])}
            players={players}
            pages={pages}
            extra={<AttachButton attachables={attachables} chosen={attached} onToggle={toggle} />}
            rows={3}
            label="Meddelande"
            placeholder="Skriv … @ för spelare, # för sidor"
          />
          <button type="submit" className={primary} disabled={pending} data-testid="message-start">
            Skicka
          </button>
        </div>
      </div>
    </form>
  );
}

const PlanIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="5" y="4" width="14" height="17" rx="2" />
    <path d="M9 4.5h6v2H9zM8.5 11h7M8.5 14.5h7M8.5 18h4" />
  </svg>
);
const BoardIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M12 5v14M7 9l2 2M9 9l-2 2M15.5 13.5a1.5 1.5 0 103 0 1.5 1.5 0 00-3 0M10 15c2-3 4-3 5.5-2" />
  </svg>
);
export const AttachmentIcon = ({ type }: { type: "plan" | "tactic" }) => (type === "plan" ? <PlanIcon /> : <BoardIcon />);

/**
 * The paper clip (TJ, 2026-12-28): a list of the team's training plans,
 * nearest session first with day and time, so nobody needs to remember a
 * plan's name, and its tactics with their situations on the board.
 */
function AttachButton({ attachables, chosen, onToggle }: { attachables: Attachable[]; chosen: string[]; onToggle: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  if (!attachables.length) return null;
  const query = q.trim().toLocaleLowerCase("sv");
  const hit = (a: Attachable) => !query || `${a.label} ${a.detail}`.toLocaleLowerCase("sv").includes(query);
  const groups = [
    { name: "Träningsplaner", items: attachables.filter((a) => a.type === "plan" && hit(a)) },
    { name: "Taktik", items: attachables.filter((a) => a.type === "tactic" && hit(a)) },
  ].filter((g) => g.items.length);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className={quiet}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Bifoga träningsplan eller taktik"
        title="Bifoga träningsplan eller taktik"
        data-testid="attach-button"
        onClick={() => setOpen((o) => !o)}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 11.5l-7.8 7.8a5 5 0 01-7.1-7.1l8.1-8.1a3.3 3.3 0 014.7 4.7l-8.1 8.1a1.7 1.7 0 01-2.4-2.4l7.4-7.4" />
        </svg>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Bifoga"
          data-overlay-popup
          className="glass absolute bottom-full left-0 z-30 mb-2 flex max-h-[min(26rem,60dvh)] w-96 flex-col max-sm:fixed max-sm:inset-x-2 max-sm:bottom-40 max-sm:w-auto rounded-2xl border border-border bg-surface p-2 shadow-lg"
          data-testid="attach-picker"
        >
          <input
            type="search"
            className={`${field} mb-1`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Sök pass eller taktik"
            aria-label="Sök pass eller taktik"
            autoFocus
          />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {groups.map((g) => (
              <section key={g.name} className="py-1">
                <h3 className="px-2 py-1 text-xs font-semibold text-muted">{g.name}</h3>
                <ul>
                  {g.items.map((a) => {
                    const on = chosen.includes(a.key);
                    return (
                      <li key={a.key}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => onToggle(a.key)}
                          className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink ${on ? "bg-primary/12" : ""}`}
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary-ink">
                            <AttachmentIcon type={a.type} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold first-letter:uppercase">{a.label}</span>
                            <span className="block truncate text-xs text-muted">{a.detail}</span>
                          </span>
                          {on && <span aria-hidden className="font-bold text-primary-ink">✓</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
            {!groups.length && <p className="p-2 text-sm text-muted">Inget hittades.</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** The chosen attachments, above the text box; a press takes one away. */
function AttachedChips({ attachables, chosen, onRemove }: { attachables: Attachable[]; chosen: string[]; onRemove: (key: string) => void }) {
  const items = chosen.flatMap((k) => attachables.filter((a) => a.key === k));
  if (!items.length) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-1.5" data-testid="attached">
      {items.map((a) => (
        <li key={a.key}>
          <button
            type="button"
            onClick={() => onRemove(a.key)}
            aria-label={`Ta bort ${a.label}`}
            className="inline-flex min-h-10 max-w-72 items-center gap-2 rounded-xl border border-border bg-surface-muted pr-2.5 pl-2 text-left text-xs hover:bg-surface"
          >
            <span className="text-primary-ink">
              <AttachmentIcon type={a.type} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold first-letter:uppercase">{a.label}</span>
              <span className="block truncate text-muted">{a.detail}</span>
            </span>
            <span aria-hidden className="ml-1 text-base text-muted">×</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
