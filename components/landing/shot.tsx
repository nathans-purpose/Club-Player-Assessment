import Image from "next/image";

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
  const common = {
    width,
    height,
    sizes,
    loading: eager ? ("eager" as const) : ("lazy" as const),
  };
  return (
    <>
      <Image
        {...common}
        alt={alt}
        src={`/startsida/${name}.webp`}
        className={`shot-light ${className}`}
      />
      <Image
        {...common}
        alt={alt}
        src={`/startsida/${name}-morkt.webp`}
        className={`shot-dark ${className}`}
      />
    </>
  );
}
