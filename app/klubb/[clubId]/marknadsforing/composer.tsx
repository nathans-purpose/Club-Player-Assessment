"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import {
  CAPTION_MAX,
  captionProblem,
  hashtags,
  isVideo,
  MEDIA_ACCEPT,
  MEDIA_BUCKET,
  MEDIA_MAX_BYTES,
  type MediaType,
  mediaPath,
  mediaProblem,
  POST_KIND_COPY,
  POST_KINDS,
  type PostKind,
  suggestedKind,
} from "@/lib/marketing/model";
import { toJpeg } from "@/lib/players/import/prepare";
import { createClient } from "@/lib/supabase/client";
import { savePost, type PostIntent } from "./actions";
import { PhonePreview } from "./phone-preview";

type Item = { path: string; type: MediaType; url: string | null; key: string };

export type Draft = {
  id: string;
  kind: PostKind;
  caption: string;
  location: string | null;
  tagged: string[];
  altText: string | null;
  media: { path: string; type: MediaType; url: string | null }[];
  date: string | null;
  time: string | null;
  status: "draft" | "scheduled" | "failed";
};

const field =
  "min-h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary-ink";
const label = "flex flex-col gap-1 text-xs font-medium text-muted";
const heading = "text-xs font-semibold tracking-wide text-muted uppercase";
const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";
const quiet =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-primary-ink";

/** A picture becomes a JPEG (Instagram takes no other kind, and the GPS position goes); a film goes as it is. */
async function prepare(file: File): Promise<{ body: Blob; type: MediaType } | null> {
  if (file.type === "video/mp4" || /\.mp4$/i.test(file.name)) return file.size <= MEDIA_MAX_BYTES ? { body: file, type: "video/mp4" } : null;
  if (file.type === "video/quicktime" || /\.mov$/i.test(file.name))
    return file.size <= MEDIA_MAX_BYTES ? { body: file, type: "video/quicktime" } : null;
  if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return null;
  const body = await toJpeg(file).catch(() => null);
  return body ? { body, type: "image/jpeg" } : null;
}

/**
 * Nytt inlägg: the kind, the files from the computer, the caption and the
 * rest on the left; the phone on the right shows the post as it will look.
 */
export function Composer({
  clubId,
  handle,
  avatar,
  initials,
  test,
  hasAccount,
  draft,
}: {
  clubId: string;
  handle: string;
  avatar: string | null;
  initials: string;
  test: boolean;
  hasAccount: boolean;
  draft: Draft | null;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<PostKind>(draft?.kind ?? "image");
  const [items, setItems] = useState<Item[]>(() => (draft?.media ?? []).map((m) => ({ ...m, key: m.path })));
  const [caption, setCaption] = useState(draft?.caption ?? "");
  const [location, setLocation] = useState(draft?.location ?? "");
  const [tagged, setTagged] = useState(draft?.tagged.map((t) => `@${t}`).join(" ") ?? "");
  const [altText, setAltText] = useState(draft?.altText ?? "");
  const [planning, setPlanning] = useState(draft?.status === "scheduled");
  const [date, setDate] = useState(draft?.date ?? "");
  const [time, setTime] = useState(draft?.time ?? "");
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const saved = useRef(new Set((draft?.media ?? []).map((m) => m.path)));
  const ids = { caption: useId(), files: useId() };

  async function add(files: File[]) {
    if (!files.length) return;
    setError(null);
    const room = 10 - items.length;
    if (room <= 0) return setError("Högst tio bilder eller filmer i ett inlägg.");
    const chosen = files.slice(0, room);
    setUploading((n) => n + chosen.length);
    const added: Item[] = [];
    for (const file of chosen) {
      const prepared = await prepare(file).catch(() => null);
      if (!prepared) {
        setError("Välj bilder, eller filmer i MP4 eller MOV under 50 MB.");
        continue;
      }
      const path = mediaPath(clubId, crypto.randomUUID(), prepared.type);
      const { error: upload } = await createClient().storage.from(MEDIA_BUCKET).upload(path, prepared.body, { contentType: prepared.type });
      if (upload) {
        setError("Filen kunde inte laddas upp. Försök igen.");
        continue;
      }
      added.push({ path, type: prepared.type, url: URL.createObjectURL(prepared.body), key: path });
    }
    setUploading((n) => n - chosen.length);
    if (!added.length) return;
    setItems((current) => {
      const next = [...current, ...added];
      setKind((k) => suggestedKind(k, next));
      return next;
    });
  }

  function remove(item: Item) {
    setItems((current) => current.filter((i) => i.key !== item.key));
    // A file not yet saved in the post goes straight away; a saved one when the post is saved.
    if (!saved.current.has(item.path)) void createClient().storage.from(MEDIA_BUCKET).remove([item.path]);
  }

  function move(from: number, to: number) {
    setItems((current) => {
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      const [m] = next.splice(from, 1);
      next.splice(to, 0, m);
      return next;
    });
  }

  function clear() {
    setKind("image");
    setItems([]);
    setCaption("");
    setLocation("");
    setTagged("");
    setAltText("");
    setPlanning(false);
    setDate("");
    setTime("");
    setError(null);
    saved.current = new Set();
  }

  const issue = mediaProblem(kind, items);
  const captionIssue = captionProblem(caption);
  const tags = hashtags(caption).length;
  const noAlt = kind === "reel" || kind === "story";

  function submit(intent: PostIntent) {
    setError(null);
    if (intent !== "draft" && issue) return setError(issue);
    if (captionIssue) return setError(captionIssue);
    if (intent !== "draft" && !hasAccount) return setError("Skriv först klubbens Instagram-konto högst upp.");
    const data = new FormData();
    if (draft) data.set("id", draft.id);
    data.set("kind", kind);
    data.set("media", JSON.stringify(items.map(({ path, type }) => ({ path, type }))));
    data.set("caption", caption);
    data.set("location", location);
    data.set("tagged", tagged);
    data.set("alt_text", altText);
    data.set("date", date);
    data.set("time", time);
    start(async () => {
      const result = await savePost(clubId, intent, data).catch(() => ({ ok: false as const, message: "Det gick inte att spara. Försök igen." }));
      if (!result.ok) return setError(result.message);
      // A post that has gone out or is planned leaves an empty form behind, so
      // coming back to Nytt inlägg never offers to send it again (TJ, 2026-12-25).
      if (intent !== "draft") clear();
      const base = `/klubb/${clubId}/marknadsforing`;
      if (intent === "publish") router.push(`${base}/kommentarer?inlagg=${result.id}&publicerat=1`);
      else if (intent === "schedule") router.push(`${base}/planerat?planerat=${result.id}`);
      else router.push(`${base}?id=${result.id}&sparat=1`);
    });
  }

  return (
    <div className="grid min-h-0 flex-1 gap-6 @4xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-3">
        <fieldset className="flex flex-col gap-1.5">
          <legend className={heading}>Typ av inlägg</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2 @xl:grid-cols-4">
            {POST_KINDS.map((k) => (
              <label
                key={k}
                className={`flex min-h-14 cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] px-2 py-1.5 text-center text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-primary-ink ${
                  kind === k ? "border-primary bg-[color-mix(in_srgb,var(--primary)_9%,var(--surface))]" : "border-border bg-surface hover:bg-surface-muted"
                }`}
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                {POST_KIND_COPY[k].label}
                <span className="text-[11px] font-normal text-muted">{POST_KIND_COPY[k].hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <span id={ids.files} className={heading}>
            Bilder och filmer från datorn
          </span>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void add([...e.dataTransfer.files]);
            }}
            className={`flex flex-wrap items-center gap-2.5 rounded-xl border bg-surface p-3 ${dragging ? "border-primary border-dashed" : "border-border"}`}
          >
            {items.map((item, i) => (
              <div key={item.key} className="group relative size-20 overflow-hidden rounded-lg bg-surface-muted">
                {item.url ? (
                  isVideo(item) ? (
                    <video src={item.url} className="size-full object-cover" muted playsInline />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.url} alt={`Bild ${i + 1}`} className="size-full object-cover" />
                  )
                ) : null}
                <span className="absolute top-1 left-1 rounded-md bg-black/60 px-1.5 text-[11px] text-white">
                  {i + 1}
                  {isVideo(item) ? " · film" : ""}
                </span>
                <button
                  type="button"
                  onClick={() => remove(item)}
                  aria-label={`Ta bort ${i + 1}`}
                  className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/60 text-sm text-white hover:bg-black/80"
                >
                  ×
                </button>
                {items.length > 1 && (
                  <div className="absolute inset-x-1 bottom-1 flex justify-between">
                    <button
                      type="button"
                      onClick={() => move(i, i - 1)}
                      disabled={i === 0}
                      aria-label={`Flytta ${i + 1} åt vänster`}
                      className="flex size-6 items-center justify-center rounded-full bg-white/85 text-sm disabled:invisible"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() => move(i, i + 1)}
                      disabled={i === items.length - 1}
                      aria-label={`Flytta ${i + 1} åt höger`}
                      className="flex size-6 items-center justify-center rounded-full bg-white/85 text-sm disabled:invisible"
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>
            ))}
            {Array.from({ length: uploading }, (_, i) => (
              <div key={`u${i}`} className="flex size-20 animate-pulse items-center justify-center rounded-lg bg-surface-muted text-xs text-muted">
                Laddar upp
              </div>
            ))}
            {items.length + uploading < 10 && (
              <button
                type="button"
                onClick={() => input.current?.click()}
                aria-describedby={ids.files}
                className="flex size-20 items-center justify-center rounded-lg border-2 border-dashed border-border text-3xl text-muted hover:border-primary hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <span aria-hidden="true">+</span>
                <span className="sr-only">Välj bilder eller filmer</span>
              </button>
            )}
            <p className="ml-1 text-xs leading-relaxed text-muted">
              Dra in bilder eller filmer hit, eller klicka på plus.
              <br />
              Ändra ordning med pilarna.
            </p>
            <input
              ref={input}
              type="file"
              multiple
              accept={MEDIA_ACCEPT}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = "";
                void add(files);
              }}
            />
          </div>
        </div>

        <label htmlFor={ids.caption} className={heading}>
          {kind === "story" ? "Text (syns inte i en story)" : "Bildtext"}
        </label>
        <textarea
          id={ids.caption}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          rows={4}
          maxLength={CAPTION_MAX + 200}
          placeholder="Skriv texten till inlägget. #hashtags och @konton blir blå."
          className="min-h-24 w-full flex-1 resize-none rounded-xl border border-border bg-surface p-3 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-primary-ink"
        />

        <div className="grid gap-2 @xl:grid-cols-3">
          <label className={label}>
            Plats
            <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={100} className={field} placeholder="Hemmaplan" />
          </label>
          <label className={label}>
            Tagga konton
            <input value={tagged} onChange={(e) => setTagged(e.target.value)} className={field} placeholder="@motståndare" />
          </label>
          <label className={label}>
            Alt-text (för synskadade)
            <input
              value={noAlt ? "" : altText}
              onChange={(e) => setAltText(e.target.value)}
              maxLength={1000}
              disabled={noAlt}
              className={`${field} disabled:opacity-50`}
              placeholder={noAlt ? "Går inte för reels och stories" : "Vad bilden visar"}
            />
          </label>
        </div>

        {planning && (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-surface p-3">
            <label className={label}>
              Dag
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
            </label>
            <label className={label}>
              Tid
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
            </label>
            <button type="button" onClick={() => submit("schedule")} disabled={pending || uploading > 0} className={primary}>
              Spara planeringen
            </button>
            <button type="button" onClick={() => setPlanning(false)} className="min-h-11 px-2 text-sm font-semibold text-muted hover:text-foreground">
              Avbryt
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          <p className={`mr-auto text-xs ${captionIssue ? "font-semibold text-danger" : "text-muted"}`}>
            {caption.length.toLocaleString("sv-SE")} / {CAPTION_MAX.toLocaleString("sv-SE")} tecken · {tags} hashtags · bilder blir JPEG
          </p>
          <button type="button" onClick={() => submit("draft")} disabled={pending || uploading > 0} className={quiet}>
            Spara utkast
          </button>
          {!planning && (
            <button type="button" onClick={() => setPlanning(true)} disabled={pending || uploading > 0} className={quiet}>
              Planera …
            </button>
          )}
          <button type="button" onClick={() => submit("publish")} disabled={pending || uploading > 0} className={primary}>
            {test ? "Publicera (test)" : "Publicera nu"}
          </button>
        </div>
      </div>

      <PhonePreview
        handle={handle}
        avatar={avatar}
        initials={initials}
        kind={kind}
        media={items}
        caption={kind === "story" ? "" : caption}
        location={location || null}
        label={issue && items.length ? issue : "Så ser inlägget ut i telefonen"}
      />
    </div>
  );
}
