"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PRESETS } from "@/lib/playing-idea/presets";
import { canWritePart, type StaffArea } from "@/lib/playing-idea/staff";
import { addNote, applyPreset } from "../actions";
import { VoiceInput } from "../voice-input";
import { buttonPrimary, buttonSecondary, card, input, tag } from "../ui";

/** The three ways in: step by step, a ready-made style, or free text and voice. */
export function StartMethods({
  clubId,
  area,
  onboardingNext,
}: {
  clubId: string;
  area: StaffArea | null;
  /** In Kom igång: where to go next, so the flow continues with the players. */
  onboardingNext?: string;
}) {
  const router = useRouter();
  const [method, setMethod] = useState<"style" | "text" | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const base = `/klubb/${clubId}/spelide`;
  const writesGame = canWritePart(area, "game");

  if (!writesGame) {
    return (
      <p className={card}>
        Spelet fylls i av klubbens tränare. Din roll fyller i sin egen del på{" "}
        <Link href={base} className="underline">
          Identitet
        </Link>
        .
      </p>
    );
  }

  function run(action: () => Promise<{ ok: true } | { ok: false; message: string }>, next: string) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) router.push(next);
      else setError(result.message);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid gap-3 md:grid-cols-3">
        <li className={`${card} flex flex-col gap-2 border-2 border-primary`}>
          <span className={`${tag} self-start`}>Rekommenderas · ca 5 min</span>
          <h2 className="text-lg font-semibold">Steg för steg</h2>
          <p className="text-sm text-muted">
            Börja med en grundfråga per del. Fördjupa sedan i den takt ni vill, allt är redan ifyllt utifrån grundfrågan.
          </p>
          <Link href={`${base}/spelet${onboardingNext ? `?next=${encodeURIComponent(onboardingNext)}` : ""}`} className={`${buttonPrimary} mt-auto self-start`}>
            Börja
          </Link>
        </li>
        <li className={`${card} flex flex-col gap-2`}>
          <span className={`${tag} self-start`}>Snabbstart</span>
          <h2 className="text-lg font-semibold">Utgå från en spelstil</h2>
          <p className="text-sm text-muted">Fyller i grundfrågorna, formationen och rollerna. Sedan justerar ni.</p>
          <button
            type="button"
            aria-expanded={method === "style"}
            onClick={() => setMethod(method === "style" ? null : "style")}
            className={`${buttonSecondary} mt-auto self-start`}
          >
            Välj spelstil
          </button>
        </li>
        <li className={`${card} flex flex-col gap-2`}>
          <span className={`${tag} self-start`}>Egna ord</span>
          <h2 className="text-lg font-semibold">Skriv eller prata</h2>
          <p className="text-sm text-muted">
            Beskriv identiteten med egna ord, skriv eller prata in. Texten sparas i Spelet, och sedan går ni igenom frågorna med den
            som stöd.
          </p>
          <button
            type="button"
            aria-expanded={method === "text"}
            onClick={() => setMethod(method === "text" ? null : "text")}
            className={`${buttonSecondary} mt-auto self-start`}
          >
            Skriv eller prata
          </button>
        </li>
      </ul>

      {method === "style" && (
        <section className={card} aria-labelledby="styles">
          <h2 id="styles" className="text-lg font-semibold">
            Spelstilar
          </h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {PRESETS.map((preset) => (
              <li key={preset.key}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(
                      () => applyPreset(clubId, preset.key),
                      `${base}/spelet${onboardingNext ? `?next=${encodeURIComponent(onboardingNext)}` : ""}`,
                    )}
                  className="flex min-h-11 w-full flex-col items-start rounded-lg border border-border p-3 text-left hover:bg-surface-muted disabled:opacity-60"
                >
                  <span className="font-semibold">{preset.name}</span>
                  <span className="text-sm text-muted">{preset.description}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-muted">Ersätter svaren på de frågor stilen fyller i. Allt går att ändra efteråt.</p>
        </section>
      )}

      {method === "text" && (
        <form
          className={`${card} flex flex-col gap-2`}
          onSubmit={(e) => {
            e.preventDefault();
            run(() => addNote(clubId, "game", text), `${base}/spelet${onboardingNext ? `?next=${encodeURIComponent(onboardingNext)}` : ""}`);
          }}
        >
          <label htmlFor="idea-text" className="text-lg font-semibold">
            Er identitet med egna ord
          </label>
          <textarea
            id="idea-text"
            rows={6}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Till exempel: Vi vill vinna andrabollar högt upp och spela snabbt på djupet …"
            className={`${input} py-2`}
          />
          <div className="flex flex-wrap items-center gap-2">
            <VoiceInput onText={(spoken) => setText((t) => (t ? `${t} ${spoken}` : spoken))} />
            <button type="submit" disabled={pending || !text.trim()} className={buttonPrimary}>
              Spara och fortsätt
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm">
          {error}
        </p>
      )}

      {onboardingNext && (
        <Link href={onboardingNext} className="inline-flex min-h-11 items-center self-start text-sm underline">
          Gör det senare och fortsätt med spelarna →
        </Link>
      )}
    </div>
  );
}
