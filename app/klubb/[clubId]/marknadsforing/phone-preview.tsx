"use client";

import { useState } from "react";
import type { MediaType, PostKind } from "@/lib/marketing/model";

export type PreviewMedia = { url: string | null; type: MediaType };

/**
 * A phone showing the post as it will look in the app: the club's account at
 * the top, the picture or film, the icons and the caption. A story and a reel
 * fill the screen. It only shows the layout; it is not Instagram's own design.
 */
export function PhonePreview({
  handle,
  avatar,
  initials,
  kind,
  media,
  caption,
  location,
  label,
  compact = false,
}: {
  handle: string;
  avatar: string | null;
  initials: string;
  kind: PostKind;
  media: PreviewMedia[];
  caption: string;
  location: string | null;
  label?: string;
  /** A little smaller, to leave room for buttons below it. */
  compact?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const at = Math.min(index, Math.max(media.length - 1, 0));
  const current = media[at];
  const full = kind === "story" || kind === "reel";

  const face = (light = false) =>
    avatar ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={avatar} alt="" className="size-7 shrink-0 rounded-full bg-white object-contain" />
    ) : (
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[9px] font-extrabold ${
          light ? "bg-white text-primary-ink" : "bg-primary text-on-primary"
        }`}
      >
        {initials}
      </span>
    );

  const picture = (className: string) =>
    current?.url ? (
      current.type === "image/jpeg" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={current.url} alt="" className={`${className} object-cover`} />
      ) : (
        <video src={current.url} className={`${className} object-cover`} muted loop autoPlay playsInline />
      )
    ) : (
      <div className={`${className} flex items-center justify-center bg-[#e9edeb] text-xs text-[#7b8781]`}>Bilden visas här</div>
    );

  return (
    <figure className="flex w-full flex-col items-center gap-2">
      <div
        className={`relative aspect-[9/19] w-full ${compact ? "max-w-[250px]" : "max-w-[290px]"} rounded-[44px] bg-[#111] p-[9px] shadow-[0_18px_44px_rgba(20,40,30,.25),inset_0_0_0_2px_#333]`}
        aria-label="Förhandsvisning i en telefon"
        role="img"
      >
        <div className="relative h-full w-full overflow-hidden rounded-[36px] bg-white text-[11.5px] leading-snug text-[#111]">
          <span aria-hidden="true" className="absolute top-2 left-1/2 z-20 h-6 w-[84px] -translate-x-1/2 rounded-full bg-black" />
          {full ? (
            <div className="absolute inset-0 bg-black">
              {picture("absolute inset-0 h-full w-full !object-contain")}
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/50 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/60 to-transparent" />
              <div className="absolute inset-x-3 top-10 flex flex-col gap-2 text-white">
                {kind === "story" && <span className="h-0.5 w-full rounded bg-white/90" />}
                <div className="flex items-center gap-2">
                  {face(true)}
                  <b className="text-[12px]">{handle}</b>
                  <span className="text-white/70">{kind === "story" ? "nu" : "Reel"}</span>
                </div>
              </div>
              {kind === "reel" && (
                <div className="absolute inset-x-3 bottom-6 text-white">
                  <p className="line-clamp-3 whitespace-pre-wrap">{caption}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col pt-9">
              <div className="flex items-center gap-2 px-3 py-2">
                {face()}
                <div className="min-w-0 flex-1 leading-tight">
                  <b className="block truncate text-[12px]">{handle}</b>
                  {location && <span className="block truncate text-[10.5px] text-[#777]">{location}</span>}
                </div>
                <span aria-hidden="true" className="text-[#777]">
                  ···
                </span>
              </div>
              <div className="relative">
                {picture("aspect-[4/5] w-full")}
                {media.length > 1 && (
                  <>
                    <span className="absolute top-2 right-2 rounded-full bg-black/60 px-2 text-[10px] text-white">
                      {at + 1}/{media.length}
                    </span>
                    {at > 0 && (
                      <button
                        type="button"
                        onClick={() => setIndex(at - 1)}
                        aria-label="Föregående bild"
                        className="absolute top-1/2 left-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-sm"
                      >
                        ‹
                      </button>
                    )}
                    {at < media.length - 1 && (
                      <button
                        type="button"
                        onClick={() => setIndex(at + 1)}
                        aria-label="Nästa bild"
                        className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-sm"
                      >
                        ›
                      </button>
                    )}
                  </>
                )}
              </div>
              {media.length > 1 && (
                <div aria-hidden="true" className="flex justify-center gap-1 pt-1.5">
                  {media.map((_, i) => (
                    <span key={i} className={`size-1 rounded-full ${i === at ? "bg-[#2a7fd6]" : "bg-[#ccc]"}`} />
                  ))}
                </div>
              )}
              <div aria-hidden="true" className="flex items-center gap-3 px-3 pt-1.5 pb-1">
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" />
                </svg>
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 12a8 8 0 01-11.5 7.2L4 20l1-4A8 8 0 1120 12z" />
                </svg>
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 4L3 11l7 2 2 7z" />
                </svg>
                <svg viewBox="0 0 24 24" className="ml-auto size-[18px]" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 3h12v18l-6-4-6 4z" />
                </svg>
              </div>
              <p className="line-clamp-5 px-3 whitespace-pre-wrap">
                <b className="mr-1">{handle}</b>
                {caption.split(/(#[\p{L}\p{N}_]+|@[A-Za-z0-9._]+)/u).map((part, i) =>
                  /^[#@]/.test(part) ? (
                    <span key={i} className="text-[#2a5ca8]">
                      {part}
                    </span>
                  ) : (
                    part
                  ),
                )}
              </p>
            </div>
          )}
          <span aria-hidden="true" className="absolute bottom-1.5 left-1/2 z-20 h-1 w-24 -translate-x-1/2 rounded-full bg-[#111]/80" />
        </div>
      </div>
      {label && <figcaption className="text-center text-xs text-muted">{label}</figcaption>}
    </figure>
  );
}
