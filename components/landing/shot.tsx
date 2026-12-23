import Image from "next/image";
import type { CSSProperties } from "react";

// A real screenshot of the app (demo club, made-up players), in the light or
// the dark version to match the page. Both are in the page; CSS shows one, and
// the hidden one is not downloaded until it is needed (lazy loading).

export function Shot({
  name,
  alt,
  width,
  height,
  sizes = "(min-width: 1024px) 50vw, 100vw",
  eager = false,
  className = "",
}: {
  /** File in public/startsida/, without the extension; the dark one ends in -morkt. */
  name: string;
  alt: string;
  width: number;
  height: number;
  sizes?: string;
  eager?: boolean;
  className?: string;
}) {
  const common = { width, height, sizes, loading: eager ? ("eager" as const) : ("lazy" as const) };
  return (
    <>
      <Image {...common} alt={alt} src={`/startsida/${name}.webp`} className={`shot-light ${className}`} />
      <Image {...common} alt={alt} src={`/startsida/${name}-morkt.webp`} className={`shot-dark ${className}`} />
    </>
  );
}

/** Part of a 1440 × 900 screenshot, in its own pixels, to show close up on a phone. */
export type Zoom = { x: number; y: number; w: number; h: number };

/**
 * A screenshot in a thin frame. On a phone a whole computer screen is too
 * small to read, so `zoom` shows just that part of it there.
 */
export function ShotFrame({
  zoom,
  phone = false,
  className = "",
  ...shot
}: Parameters<typeof Shot>[0] & { zoom?: Zoom; phone?: boolean }) {
  const style = zoom
    ? ({ "--zx": zoom.x, "--zy": zoom.y, "--zw": zoom.w, "--zh": zoom.h } as CSSProperties)
    : undefined;
  return (
    <div
      style={style}
      className={`shot-frame overflow-hidden border border-border bg-surface ${
        phone ? "rounded-[1.75rem]" : "rounded-xl"
      } ${zoom ? "shot-zoom" : ""} ${className}`}
    >
      {/* Zoomed in on a phone, so the picture needs more pixels there. */}
      <Shot
        {...shot}
        sizes={shot.sizes ?? (zoom ? "(min-width: 640px) 60vw, 250vw" : undefined)}
        className="block h-auto w-full"
      />
    </div>
  );
}
