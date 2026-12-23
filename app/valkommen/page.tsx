import type { Metadata } from "next";
import Link from "next/link";
import { LandingDemo } from "@/components/landing/demo";
import { SiteHeader } from "@/components/landing/site-header";
import { MenuIcon } from "@/components/menu-icon";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import type { MenuItem } from "@/lib/navigation/menu";

export const metadata: Metadata = {
  title: `${APP_NAME} – bedöm spelarna tillsammans`,
  description:
    "Klubbens ledare bedömer spelarna utifrån er spelidé. Appen lägger ihop omdömena till en tydlig bild av truppen.",
};

// The public start page. Signed-out visitors see it at "/" (lib/supabase/proxy.ts
// rewrites there); signed-in members land in their club as before.

const STEPS: { title: string; body: string }[] = [
  {
    title: "Beskriv er spelidé",
    body: "Hur laget vill spela, i stort och per position. Den blir måttstocken som spelarna bedöms mot.",
  },
  {
    title: "Ledarna bedömer",
    body: "Varje ledare bedömer spelarna på egen hand, i telefonen. Frågorna följer det positionen kräver.",
  },
  {
    title: "Se hela truppen",
    body: "Omdömena läggs ihop: lagbild, styrkor, var alternativen saknas och vad laget behöver framåt.",
  },
];

const PARTS: { icon: MenuItem; title: string; body: string }[] = [
  { icon: "squad", title: "Trupp", body: "Lagbild, spelarkort och all data om spelarna." },
  { icon: "tactics", title: "Taktik", body: "Taktiktavla med uppställning och spelsätt." },
  { icon: "scouting", title: "Scouting", body: "Scouttavla och rapporter om tänkbara spelare." },
  { icon: "training", title: "Träning", body: "Närvaro, fys och vem som är tillgänglig." },
  { icon: "match", title: "Match", body: "Matchutvärdering och liverapport om motståndaren." },
  { icon: "season", title: "Säsong", body: "Säsongsplan, utvärdering och nästa säsongs trupp." },
];

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col overflow-x-clip">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-20 px-4 pb-20 sm:px-6 sm:gap-28">
        <section className="grid items-center gap-10 pt-6 sm:pt-14 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
          <div className="flex flex-col items-start gap-5">
            <p className="rounded-full bg-tile px-3 py-1 text-sm font-medium text-primary-ink">
              {t("landing.eyebrow", "För föreningar och lag")}
            </p>
            <h1 className="text-[2.25rem] leading-[1.08] font-bold sm:text-5xl">
              {t("landing.title", "Bedöm spelarna tillsammans, utifrån er spelidé.")}
            </h1>
            <p className="max-w-xl text-lg text-muted">
              {t(
                "landing.lead",
                "Klubbens ledare bedömer spelarna i telefonen. Appen lägger ihop omdömena till en tydlig bild av truppen: styrkor, luckor och vad laget behöver.",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/kom-igang"
                className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
              >
                {t("landing.cta.start", "Skapa en klubb")}
              </Link>
              <Link
                href="/sa-fungerar-det"
                className="inline-flex min-h-12 items-center rounded-full px-5 font-semibold text-primary-ink hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                {t("landing.cta.how", "Så fungerar det")} <span aria-hidden="true">&nbsp;→</span>
              </Link>
            </div>
          </div>
          <LandingDemo />
        </section>

        <section aria-labelledby="steps-heading" className="flex flex-col gap-6">
          <h2 id="steps-heading" className="text-2xl font-semibold sm:text-3xl">
            {t("landing.steps.title", "Så går det till")}
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="card card-glow flex flex-col gap-2 p-6">
                <span className="num text-sm text-primary-ink">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="text-lg font-semibold">{t(`landing.steps.${i}.title`, step.title)}</h3>
                <p className="text-muted">{t(`landing.steps.${i}.body`, step.body)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="parts-heading" className="grid gap-8 lg:grid-cols-[1fr_2fr]">
          <div className="flex flex-col gap-3">
            <h2 id="parts-heading" className="text-2xl font-semibold sm:text-3xl">
              {t("landing.parts.title", "Ta med det klubben behöver")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.parts.body",
                "Bedömningen, spelidén och truppen finns alltid. Resten väljer klubben själv, och det går att ändra när som helst.",
              )}
            </p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {PARTS.map((part) => (
              <li key={part.icon} className="card flex items-start gap-3 p-4">
                <span className="icon-tile">
                  <MenuIcon item={part.icon} className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold">{t(`landing.parts.${part.icon}`, part.title)}</span>
                  <span className="block text-sm text-muted">{t(`landing.parts.${part.icon}.body`, part.body)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="who-heading" className="grid gap-4 md:grid-cols-2">
          <div className="card card-glow flex flex-col gap-3 p-6 sm:p-8">
            <h2 id="who-heading" className="text-xl font-semibold">
              {t("landing.who.title", "Byggd för klubbar som drivs av ideella ledare")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.who.body",
                "Enkel nog för ett lag i de lägre serierna, med plats att växa mot en hel förening med flera lag, sportchef och styrelse.",
              )}
            </p>
          </div>
          <div className="card card-glow flex flex-col gap-3 p-6 sm:p-8">
            <h2 className="text-xl font-semibold">{t("landing.data.title", "Klubbens uppgifter är klubbens")}</h2>
            <p className="text-muted">
              {t(
                "landing.data.body",
                "Varje person ser det som rör deras roll. Klubben kan när som helst exportera allt eller radera klubben.",
              )}{" "}
              <Link href="/integritet" className="font-medium text-primary-ink">
                {t("landing.data.link", "Läs om integritet")}
              </Link>
            </p>
          </div>
        </section>

        <section className="card card-glow flex flex-col items-start gap-4 p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10">
          <div>
            <h2 className="text-2xl font-semibold">{t("landing.end.title", "Kom igång med er klubb")}</h2>
            <p className="mt-1 text-muted">
              {t("landing.end.body", "Skapa klubben, lägg in spelarna och bjud in ledarna.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/kom-igang"
              className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
            >
              {t("landing.cta.start", "Skapa en klubb")}
            </Link>
            <Link
              href="/logga-in"
              className="inline-flex min-h-12 items-center rounded-full px-5 font-semibold text-primary-ink hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
            >
              {t("landing.nav.login", "Logga in")}
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
