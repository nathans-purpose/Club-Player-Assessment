"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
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
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState<number | null>(null);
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
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(at, at);
    });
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
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="relative flex min-w-0 flex-1 items-end gap-1.5">
      <div className="flex shrink-0 gap-1">
        <button type="button" className={quiet} onClick={() => insertSign("@")} aria-label="Nämn en spelare" title="Nämn en spelare">
          @
        </button>
        <button type="button" className={quiet} onClick={() => insertSign("#")} aria-label="Länka till en sida" title="Länka till en sida">
          #
        </button>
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
        className={`${field} max-h-48 min-w-0 flex-1 resize-none py-2.5 leading-snug`}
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
export function Composer({ clubId, threadId, players, pages }: { clubId: string; threadId: string; players: MentionPlayer[]; pages: MentionPage[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () => {
    if (!text.trim() || pending) return;
    start(async () => {
      const r = await sendMessage(clubId, threadId, { body: text, picked });
      if (!r.ok) return setError(r.message);
      setText("");
      setPicked([]);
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
      <div className="flex items-end gap-1.5">
        <MentionBox
          value={text}
          onChange={setText}
          picked={picked}
          onPick={(p) => setPicked((all) => [...all, p])}
          players={players}
          pages={pages}
          onSubmit={send}
          rows={1}
          label="Skriv ett meddelande"
          placeholder="Skriv … @ för spelare, # för sidor"
        />
        <button type="submit" className={primary} disabled={pending || !text.trim()} data-testid="message-send">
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
}: {
  clubId: string;
  people: Person[];
  players: MentionPlayer[];
  pages: MentionPage[];
  initialTo: string[];
  backHref: string | null;
}) {
  const router = useRouter();
  const [to, setTo] = useState<string[]>(initialTo);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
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
    if (!text.trim()) return setError("Skriv något först.");
    start(async () => {
      const r = await startThread(clubId, { recipients: to, subject, body: text, picked });
      if (!r.ok) return setError(r.message);
      router.push(`/klubb/${clubId}/meddelanden?t=${r.threadId}`);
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
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5 max-sm:pl-14 sm:px-4">
        {backHref && (
          <Link
            href={backHref}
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
        <div className="flex items-end gap-1.5">
          <MentionBox
            value={text}
            onChange={setText}
            picked={picked}
            onPick={(p) => setPicked((all) => [...all, p])}
            players={players}
            pages={pages}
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
