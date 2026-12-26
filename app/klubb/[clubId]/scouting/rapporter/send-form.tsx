"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  SUBMISSION_KIND_HINTS,
  SUBMISSION_KIND_LABELS,
  SUBMISSION_KINDS,
  type RecipientOption,
  type SubmissionKind,
} from "@/lib/staff-tabs/submissions";
import { sendSubmission } from "../actions";

const field = "min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const label = "flex flex-col gap-1 text-xs font-medium text-muted";
const primary =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

export type SendPlayer = { id: string; label: string; reports: { id: string; label: string }[] };
export type SendOpponent = { id: string; label: string };

/** "Skicka internt": a scout report, an opponent analysis or an analysis of your own, to the people the sender picks. */
export function SendForm({
  clubId,
  players,
  opponents,
  recipients,
  initial,
}: {
  clubId: string;
  players: SendPlayer[];
  opponents: SendOpponent[];
  recipients: RecipientOption[];
  initial: { kind: SubmissionKind; playerId: string; reportId: string; opponentId: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<SubmissionKind>(initial.kind);
  const [playerId, setPlayerId] = useState(initial.playerId);
  const [reportId, setReportId] = useState(initial.reportId);
  const [opponentId, setOpponentId] = useState(initial.opponentId);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  // The sporting director is picked to begin with, as before.
  const firstPick = recipients.find((r) => r.key === "sporting") ?? recipients[0];
  const [to, setTo] = useState<string[]>(firstPick ? [firstPick.key] : []);
  const player = players.find((p) => p.id === playerId) ?? null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSent(null);
    const picked = recipients.filter((r) => to.includes(r.key));
    if (picked.length === 0) {
      setError("Välj vem som ska få det.");
      return;
    }
    start(async () => {
      const result = await sendSubmission(clubId, {
        kind,
        title,
        message,
        scoutedPlayerId: kind === "player" ? playerId || null : null,
        scoutReportId: kind === "player" ? reportId || null : null,
        opponentReportId: kind === "opponent" ? opponentId || null : null,
        recipientRoleIds: picked.flatMap((r) => r.roleIds),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      // The page stays mounted between visits, so the form is emptied by hand.
      setTitle("");
      setMessage("");
      setPlayerId("");
      setReportId("");
      setOpponentId("");
      setSent(picked.map((r) => r.label).join(", "));
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-1 text-sm text-muted">Vad skickar du?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {SUBMISSION_KINDS.map((k) => (
            <label
              key={k}
              className={`flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3 focus-within:outline-2 focus-within:outline-primary-ink ${
                kind === k ? "border-2 border-primary bg-primary/8" : "border-border"
              }`}
            >
              <input type="radio" name="submission-kind" className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
              <span className="font-semibold">{SUBMISSION_KIND_LABELS[k]}</span>
              <span className="text-sm text-muted">{SUBMISSION_KIND_HINTS[k]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "player" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Spelare
            <select
              className={field}
              value={playerId}
              onChange={(e) => {
                setPlayerId(e.target.value);
                setReportId(players.find((p) => p.id === e.target.value)?.reports[0]?.id ?? "");
              }}
              required
            >
              <option value="">Välj från tavlan</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Rapport
            <select className={field} value={reportId} onChange={(e) => setReportId(e.target.value)} disabled={!player || player.reports.length === 0}>
              <option value="">{player && player.reports.length === 0 ? "Ingen rapport än" : "Hela spelaren, ingen viss rapport"}</option>
              {player?.reports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {kind === "opponent" && (
        <label className={label}>
          Liverapport
          <select className={field} value={opponentId} onChange={(e) => setOpponentId(e.target.value)}>
            <option value="">{opponents.length ? "Välj rapport, eller skriv analysen nedan" : "Inga liverapporter än, skriv analysen nedan"}</option>
            {opponents.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <fieldset>
        <legend className="mb-1 text-sm text-muted">Till vem?</legend>
        {recipients.length === 0 ? (
          <p className="text-sm text-muted">Klubben har ingen sportchef, styrelse eller tränare med konto än.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {recipients.map((r) => {
              const on = to.includes(r.key);
              return (
                <label
                  key={r.key}
                  className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm focus-within:outline-2 focus-within:outline-primary-ink ${
                    on ? "border-primary bg-primary/10 font-semibold" : "border-border"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setTo((list) => (on ? list.filter((k) => k !== r.key) : [...list, r.key]))}
                  />
                  {r.label}
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      <label className={label}>
        {kind === "analysis" ? "Rubrik" : "Rubrik (valfri)"}
        <input
          className={field}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required={kind === "analysis" || (kind === "opponent" && !opponentId)}
          placeholder={kind === "player" ? "Spelarens namn om du lämnar tomt" : kind === "opponent" ? "Motståndarens namn om du lämnar tomt" : "Till exempel: Så pressar lagen i division 2"}
        />
      </label>
      <label className={label}>
        {kind === "analysis" ? "Analysen" : "Det viktigaste i några rader"}
        <textarea
          className={`${field} min-h-28 py-2`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={2000}
          required={kind === "analysis" || (kind === "opponent" && !opponentId)}
          placeholder="Några rader räcker. Rapporten följer med."
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={primary} disabled={pending}>
          {pending ? "Skickar …" : "Skicka"}
        </button>
        {sent && (
          <p role="status" className="text-sm font-medium text-primary-ink">
            Skickat till {sent}. De ser det under Rapporter och i Notiser.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </form>
  );
}
