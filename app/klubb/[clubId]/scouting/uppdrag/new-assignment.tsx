"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  ATTRIBUTE_GROUP_LABELS,
  ATTRIBUTE_GROUPS,
  ATTRIBUTE_KEYS,
  ATTRIBUTES,
  POSITION_GROUP_LABELS,
  POSITION_GROUPS,
  type AttributeKey,
  type PositionGroup,
} from "@/lib/playing-idea/attributes";
import {
  ASSIGNMENT_KIND_HINTS,
  ASSIGNMENT_KIND_LABELS,
  ASSIGNMENT_KINDS,
  PRIORITY_LABELS,
  PRIORITY_LEVELS,
  profileTitle,
  type AssignmentKind,
  type PriorityItem,
  type PriorityLevel,
  type Receiver,
} from "@/lib/staff-tabs/assignments";
import { FEET, FOOT_LABELS, type Foot } from "@/lib/staff-tabs/scouting";
import { createAssignment } from "../actions";
import { ScoutedFieldsEditor, yearOrNull, type ScoutedFields } from "../scouted-fields";

const field = "min-h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const fieldAuto = "min-h-10 rounded-lg border border-border bg-surface px-2 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const iconButton =
  "grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface text-sm font-semibold hover:bg-surface-muted disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary-ink";
const label = "flex flex-col gap-1 text-xs font-medium text-muted";
const primary =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const quiet =
  "inline-flex min-h-10 items-center justify-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

type Scout = { userId: string; name: string; area: string | null };
const EMPTY_PLAYER: ScoutedFields = { fullName: "", birthYear: "", currentClub: "", group: "", foot: "" };
const ageOrNull = (s: string) => (/^\d{1,2}$/.test(s) ? Number(s) : null);

/**
 * "Nytt uppdrag": the sporting director's directive to the recruitment team.
 * A window on a computer, a sheet from the bottom on a phone.
 */
export function NewAssignment({
  clubId,
  headScout,
  scouts,
  boardPlayers,
  suggestedPriorities,
  attributesByGroup,
}: {
  clubId: string;
  headScout: { name: string } | null;
  scouts: Scout[];
  boardPlayers: { id: string; label: string }[];
  suggestedPriorities: PriorityItem[];
  attributesByGroup: Record<PositionGroup, AttributeKey[]>;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [kind, setKind] = useState<AssignmentKind>("profile");
  const [group, setGroup] = useState<PositionGroup | "">("");
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [foot, setFoot] = useState<Foot | "">("");
  const [attributes, setAttributes] = useState<AttributeKey[]>([]);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [where, setWhere] = useState("");
  const [note, setNote] = useState("");
  const [priority, setPriority] = useState<PriorityLevel>("normal");
  const [dueOn, setDueOn] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [newPlayer, setNewPlayer] = useState(EMPTY_PLAYER);
  const [priorities, setPriorities] = useState<PriorityItem[]>(suggestedPriorities);
  const [receiver, setReceiver] = useState<Receiver>(headScout ? "head_scout" : "team");
  const [scoutId, setScoutId] = useState("");

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);

  // Pages stay mounted in the background (cacheComponents): start blank each time.
  function reset() {
    setKind("profile");
    setGroup("");
    setAgeMin("");
    setAgeMax("");
    setFoot("");
    setAttributes([]);
    setAdding(false);
    setTitle("");
    setTitleTouched(false);
    setWhere("");
    setNote("");
    setPriority("normal");
    setDueOn("");
    setPlayerId("");
    setNewPlayer(EMPTY_PLAYER);
    setPriorities(suggestedPriorities);
    setReceiver(headScout ? "head_scout" : "team");
    setScoutId("");
    setError(null);
  }

  function close() {
    setOpen(false);
    reset();
  }

  const autoTitle = profileTitle(group || null, ageOrNull(ageMin), ageOrNull(ageMax));
  const shownTitle = titleTouched ? title : autoTitle;

  function chooseGroup(g: PositionGroup | "") {
    setGroup(g);
    setAttributes(g ? attributesByGroup[g] : []);
  }

  function movePriority(i: number, by: -1 | 1) {
    setPriorities((list) => {
      const next = [...list];
      const [item] = next.splice(i, 1);
      next.splice(i + by, 0, item);
      return next;
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (kind === "player" && !playerId && newPlayer.birthYear && !yearOrNull(newPlayer.birthYear)) {
      setError("Skriv födelseåret med fyra siffror.");
      return;
    }
    start(async () => {
      const result = await createAssignment(clubId, {
        kind,
        title: kind === "profile" ? shownTitle.trim() : "",
        receiver: kind === "priority" ? "team" : receiver,
        scoutId: receiver === "scout" ? scoutId || null : null,
        group: group || null,
        ageMin: ageOrNull(ageMin),
        ageMax: ageOrNull(ageMax),
        foot: foot || null,
        attributes,
        where: where.trim() || null,
        note: note.trim() || null,
        priority,
        dueOn: dueOn || null,
        scoutedPlayerId: kind === "player" ? playerId || null : null,
        newPlayer:
          kind === "player" && !playerId && newPlayer.fullName.trim() && newPlayer.group
            ? {
                fullName: newPlayer.fullName,
                birthYear: yearOrNull(newPlayer.birthYear),
                currentClub: newPlayer.currentClub.trim() || null,
                group: newPlayer.group,
                foot: newPlayer.foot || null,
              }
            : null,
        priorities: kind === "priority" ? priorities : [],
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      close();
      router.refresh();
    });
  }

  const unused = POSITION_GROUPS.filter((g) => !priorities.some((p) => p.group === g));

  return (
    <>
      <button type="button" className={primary} onClick={() => setOpen(true)}>
        + Nytt uppdrag
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={close}
        className="mx-0 mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-border bg-surface p-0 text-left text-foreground shadow-xl backdrop:bg-black/40 sm:m-auto sm:w-[46rem] sm:max-w-[calc(100vw-2rem)] sm:rounded-3xl"
      >
        <form onSubmit={submit} className="flex flex-col gap-4 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="text-lg font-semibold">
              Nytt uppdrag till rekryteringsteamet
            </h2>
            <button type="button" onClick={close} aria-label="Stäng" className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:bg-surface-muted">
              ×
            </button>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm text-muted">Vad gäller det?</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ASSIGNMENT_KINDS.map((k) => (
                <label
                  key={k}
                  className={`flex cursor-pointer flex-col rounded-xl border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary-ink ${
                    kind === k ? "border-2 border-primary bg-primary/8" : "border-border"
                  }`}
                >
                  <input type="radio" name="kind" className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
                  <span className="font-semibold">{ASSIGNMENT_KIND_LABELS[k]}</span>
                  <span className="text-sm text-muted">{ASSIGNMENT_KIND_HINTS[k]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {kind === "priority" && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted">Ordningen är förifylld från Kommande säsonger: först positioner där det fattas spelare. Ändra fritt.</p>
              <ol className="flex flex-col gap-1.5">
                {priorities.map((p, i) => (
                  <li key={p.group} className="flex items-center gap-1.5 rounded-lg border border-border p-1.5 pl-2">
                    <span className="w-5 text-center font-bold text-primary-ink">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{POSITION_GROUP_LABELS[p.group]}</span>
                    <select
                      aria-label={`Prioritet för ${POSITION_GROUP_LABELS[p.group]}`}
                      className={fieldAuto}
                      value={p.level}
                      onChange={(e) =>
                        setPriorities((list) => list.map((x) => (x.group === p.group ? { ...x, level: e.target.value as PriorityLevel } : x)))
                      }
                    >
                      {PRIORITY_LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {PRIORITY_LABELS[l]}
                        </option>
                      ))}
                    </select>
                    <button type="button" className={iconButton} disabled={i === 0} onClick={() => movePriority(i, -1)} aria-label={`Flytta upp ${POSITION_GROUP_LABELS[p.group]}`}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      disabled={i === priorities.length - 1}
                      onClick={() => movePriority(i, 1)}
                      aria-label={`Flytta ner ${POSITION_GROUP_LABELS[p.group]}`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      onClick={() => setPriorities((list) => list.filter((x) => x.group !== p.group))}
                      aria-label={`Ta bort ${POSITION_GROUP_LABELS[p.group]}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ol>
              {unused.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {unused.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className="min-h-9 rounded-full border border-dashed border-border px-3 text-sm hover:bg-surface-muted"
                      onClick={() => setPriorities((list) => [...list, { group: g, level: "normal" }])}
                    >
                      + {POSITION_GROUP_LABELS[g]}
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted">Prioriteringen går till hela rekryteringsteamet och ersätter den förra.</p>
            </div>
          )}

          {kind === "profile" && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={label}>
                  Position
                  <select className={field} required value={group} onChange={(e) => chooseGroup(e.target.value as PositionGroup | "")}>
                    <option value="">Välj position</option>
                    {POSITION_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {POSITION_GROUP_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={label}>
                  Ålder
                  <div className="flex items-center gap-2">
                    <input aria-label="Lägsta ålder" className={field} inputMode="numeric" placeholder="från" value={ageMin} onChange={(e) => setAgeMin(e.target.value.replace(/\D/g, "").slice(0, 2))} />
                    –
                    <input aria-label="Högsta ålder" className={field} inputMode="numeric" placeholder="till" value={ageMax} onChange={(e) => setAgeMax(e.target.value.replace(/\D/g, "").slice(0, 2))} />
                  </div>
                </div>
                <label className={label}>
                  Fot
                  <select className={field} value={foot} onChange={(e) => setFoot(e.target.value as Foot | "")}>
                    <option value="">Spelar ingen roll</option>
                    {FEET.map((f) => (
                      <option key={f} value={f}>
                        {FOOT_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <p className="text-xs font-medium text-muted">
                  Viktigast hos spelaren{" "}
                  {group && <span className="text-primary-ink">(förifyllt från lagets identitet för {POSITION_GROUP_LABELS[group].toLowerCase()}, ändra fritt)</span>}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {attributes.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setAttributes((a) => a.filter((x) => x !== k))}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full bg-primary/12 px-3 text-sm font-medium text-primary-ink hover:bg-primary/20"
                      aria-label={`Ta bort ${ATTRIBUTES[k].name}`}
                    >
                      {ATTRIBUTES[k].name} ×
                    </button>
                  ))}
                  {attributes.length < 8 && (
                    <button type="button" className="min-h-8 rounded-full border border-dashed border-border px-3 text-sm hover:bg-surface-muted" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
                      + Lägg till
                    </button>
                  )}
                </div>
                {adding && (
                  <div className="mt-2 grid gap-2 rounded-xl bg-surface-muted p-3 sm:grid-cols-2">
                    {ATTRIBUTE_GROUPS.filter((g) => (group === "GK" ? true : g !== "goalkeeping")).map((g) => (
                      <div key={g}>
                        <p className="text-xs font-semibold text-muted">{ATTRIBUTE_GROUP_LABELS[g]}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {ATTRIBUTE_KEYS.filter((k) => ATTRIBUTES[k].group === g && !attributes.includes(k)).map((k) => (
                            <button
                              key={k}
                              type="button"
                              className="min-h-8 rounded-full border border-border bg-surface px-2.5 text-xs hover:border-primary"
                              onClick={() => setAttributes((a) => (a.length < 8 ? [...a, k] : a))}
                            >
                              {ATTRIBUTES[k].name}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <label className={label}>
                Rubrik
                <input
                  className={field}
                  maxLength={120}
                  value={shownTitle}
                  onChange={(e) => {
                    setTitleTouched(true);
                    setTitle(e.target.value);
                  }}
                />
              </label>
            </>
          )}

          {kind === "player" && (
            <div className="flex flex-col gap-3">
              <label className={label}>
                Spelare från scoutingtavlan
                <select className={field} value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
                  <option value="">En ny spelare (fyll i nedan)</option>
                  {boardPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              {!playerId && (
                <div className="rounded-xl bg-surface-muted p-3">
                  <ScoutedFieldsEditor value={newPlayer} onChange={(patch) => setNewPlayer((v) => ({ ...v, ...patch }))} />
                  <p className="mt-2 text-xs text-muted">Spelaren läggs också på scoutingtavlan som Upptäckt.</p>
                </div>
              )}
            </div>
          )}

          {kind !== "priority" && (
            <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
              {kind === "profile" ? (
                <label className={label}>
                  Var ska de leta?
                  <input className={field} maxLength={200} placeholder="T.ex. Div 2–4 Stockholm, U19-serier" value={where} onChange={(e) => setWhere(e.target.value)} />
                </label>
              ) : (
                <span className="max-sm:hidden" />
              )}
              <label className={label}>
                Prioritet
                <select className={field} value={priority} onChange={(e) => setPriority(e.target.value as PriorityLevel)}>
                  {PRIORITY_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {PRIORITY_LABELS[l]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Klart senast
                <input type="date" className={field} value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
              </label>
            </div>
          )}

          <label className={label}>
            {kind === "player" ? "Vad vill du veta?" : kind === "priority" ? "Dina ord till teamet (valfritt)" : "Till teamet (valfritt)"}
            <textarea
              className={`${field} min-h-20 py-2`}
              maxLength={1000}
              placeholder={
                kind === "player"
                  ? "T.ex. Hur ser han ut mot lag som pressar högt? Se gärna två matcher."
                  : kind === "priority"
                    ? "T.ex. Vi satsar på yngre spelare. Lägg tid på högerbacken först."
                    : "T.ex. Ska orka hela kanten i vår 4-3-3. Ålder viktigare än nuvarande nivå."
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          {kind !== "priority" && (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm text-muted">Vem tar emot?</legend>
              <label className={`flex min-h-10 items-center gap-2 text-sm ${headScout ? "cursor-pointer" : "opacity-60"}`}>
                <input type="radio" name="receiver" disabled={!headScout} checked={receiver === "head_scout"} onChange={() => setReceiver("head_scout")} />
                <span>
                  <b>Huvudscouten fördelar</b>{" "}
                  <span className="text-muted">
                    {headScout ? `– ${headScout.name}, ledare för Rekrytering i organisationen` : "– ingen huvudscout än (ledaren för gruppen Rekrytering i Personal › Organisation)"}
                  </span>
                </span>
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="receiver" checked={receiver === "team"} onChange={() => setReceiver("team")} />
                <span>
                  Hela rekryteringsteamet <span className="text-muted">– alla ser det, den som har tid tar det</span>
                </span>
              </label>
              <label className="flex min-h-10 cursor-pointer flex-wrap items-center gap-2 text-sm">
                <input type="radio" name="receiver" checked={receiver === "scout"} onChange={() => setReceiver("scout")} disabled={scouts.length === 0} />
                <span>En viss scout</span>
                {receiver === "scout" && (
                  <select aria-label="Vilken scout" className={fieldAuto} value={scoutId} onChange={(e) => setScoutId(e.target.value)} required>
                    <option value="">Välj scout</option>
                    {scouts.map((s) => (
                      <option key={s.userId} value={s.userId}>
                        {s.name}
                        {s.area ? ` · ${s.area}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            </fieldset>
          )}

          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">Mottagarna får en notis direkt.</p>
            <div className="flex gap-2">
              <button type="button" className={quiet} onClick={close}>
                Avbryt
              </button>
              <button type="submit" className={primary} disabled={pending}>
                Skicka uppdraget
              </button>
            </div>
          </div>
        </form>
      </dialog>
    </>
  );
}
