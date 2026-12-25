import Link from "next/link";
import {
  type Decision,
  DECISION_STATUSES,
  isLate,
  LINK_LABELS,
  LINK_PATHS,
  shortDate,
  STATUS_LABELS,
  type DecisionLink,
} from "@/lib/board/model";
import { t } from "@/lib/i18n";
import { saveDecision, setDecisionStatus } from "./actions";
import { area, buttonPrimary, buttonQuiet, decisionIcon, field, label, LockPill } from "./ui";

type Person = { userId: string; name: string; onBoard: boolean };

/** A decision under its agenda point: what, who, by when, and its status. */
export function DecisionLine({
  clubId,
  decision,
  people,
  userId,
  isBoard,
  today,
  readOnly = false,
}: {
  clubId: string;
  decision: Decision;
  people: Person[];
  userId: string;
  isBoard: boolean;
  today: string;
  /** In the meeting's overview: the status shows, but is changed under Beslut. */
  readOnly?: boolean;
}) {
  const owner = people.find((p) => p.userId === decision.ownerId)?.name;
  const late = isLate(decision, today);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-l-[3px] border-border border-l-primary bg-surface px-3 py-2 text-sm">
      {decisionIcon}
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{t("board.decision", "Beslut")}:</span> {decision.text}
        {decision.linkedTo && <LinkTo clubId={clubId} link={decision.linkedTo} />}
        {decision.boardOnly && (
          <span className="ml-2">
            <LockPill>{t("board.boardOnly", "Bara styrelsen")}</LockPill>
          </span>
        )}
      </p>
      <span className={`text-xs whitespace-nowrap ${late ? "font-semibold text-danger" : "text-muted"}`}>
        {[owner, decision.dueOn ? `senast ${shortDate(decision.dueOn, today)}` : null].filter(Boolean).join(" · ")}
      </span>
      <StatusButtons clubId={clubId} decision={decision} canChange={!readOnly && (isBoard || decision.ownerId === userId)} today={today} />
    </div>
  );
}

export function LinkTo({ clubId, link }: { clubId: string; link: DecisionLink }) {
  return (
    <Link href={`/klubb/${clubId}/${LINK_PATHS[link]}`} className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-primary-ink hover:underline">
      ↗ {LINK_LABELS[link]}
    </Link>
  );
}

/** Three small buttons for the status; the current one is filled. Readers see only the status. */
export function StatusButtons({
  clubId,
  decision,
  canChange,
  today,
}: {
  clubId: string;
  decision: Decision;
  canChange: boolean;
  today: string;
}) {
  const late = isLate(decision, today);
  if (!canChange || decision.dropped) {
    return (
      <span className={`text-xs font-semibold ${late ? "text-danger" : "text-muted"}`}>
        {decision.dropped ? STATUS_LABELS.dropped : late ? STATUS_LABELS.late : STATUS_LABELS[decision.status]}
      </span>
    );
  }
  return (
    <span role="group" aria-label={t("board.status", "Status")} className="inline-flex rounded-full border border-border bg-surface p-0.5">
      {DECISION_STATUSES.map((s) => {
        const on = decision.status === s;
        const tone =
          s === "done"
            ? "bg-[color-mix(in_srgb,var(--scale-high)_34%,var(--surface))] text-primary-ink"
            : s === "in_progress"
              ? "bg-[color-mix(in_srgb,var(--scale-mid)_36%,var(--surface))] text-[#6b5310] dark:text-[#f1d48a]"
              : late
                ? "bg-[color-mix(in_srgb,var(--scale-low)_24%,var(--surface))] text-danger"
                : "bg-surface-muted text-foreground";
        return (
          <form key={s} action={setDecisionStatus.bind(null, clubId, decision.id, s)}>
            <button
              aria-pressed={on}
              className={`min-h-8 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ${on ? tone : "text-muted hover:text-foreground"}`}
            >
              {s === "not_started" && on && late ? STATUS_LABELS.late : STATUS_LABELS[s]}
            </button>
          </form>
        );
      })}
    </span>
  );
}

/** Add a decision (on a meeting point or on its own) or change one. */
export function DecisionForm({
  clubId,
  people,
  decision,
  meetingId,
  agendaItemId,
  boardOnly,
  back,
  cancel,
}: {
  clubId: string;
  people: Person[];
  decision?: Decision;
  meetingId?: string;
  agendaItemId?: string;
  boardOnly?: boolean;
  back: string;
  cancel: string;
}) {
  return (
    <form action={saveDecision.bind(null, clubId)} className="flex flex-col gap-2">
      {decision && <input type="hidden" name="id" value={decision.id} />}
      {meetingId && <input type="hidden" name="meeting_id" value={meetingId} />}
      {agendaItemId && <input type="hidden" name="agenda_item_id" value={agendaItemId} />}
      <input type="hidden" name="back" value={back} />
      <label className={label}>
        {t("board.decision.text", "Beslut")}
        <textarea name="text" required rows={2} maxLength={300} defaultValue={decision?.text} className={area} />
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className={label}>
          {t("board.decision.owner", "Ansvarig")}
          <select name="owner_id" defaultValue={decision?.ownerId ?? ""} className={field}>
            <option value="">{t("board.decision.noOwner", "Ingen ännu")}</option>
            {people.map((p) => (
              <option key={p.userId} value={p.userId}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          {t("board.decision.due", "Senast")}
          <input type="date" name="due_on" defaultValue={decision?.dueOn ?? ""} className={field} />
        </label>
        <label className={label}>
          {t("board.decision.link", "Kopplat till")}
          <select name="linked_to" defaultValue={decision?.linkedTo ?? ""} className={field}>
            <option value="">–</option>
            {(Object.keys(LINK_LABELS) as DecisionLink[]).map((k) => (
              <option key={k} value={k}>
                {LINK_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="board_only" defaultChecked={decision?.boardOnly ?? boardOnly} className="size-4 accent-[var(--primary)]" />
        {t("board.boardOnly", "Bara styrelsen")}
      </label>
      <div className="flex gap-2">
        <button className={buttonPrimary}>{t("board.save", "Spara")}</button>
        <Link href={cancel} className={buttonQuiet}>
          {t("board.cancel", "Avbryt")}
        </Link>
      </div>
    </form>
  );
}
