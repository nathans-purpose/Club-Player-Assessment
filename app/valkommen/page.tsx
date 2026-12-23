import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AmbientBackground } from "@/components/ambient-background";
<<<<<<< HEAD
import { DeviceShot } from "@/components/landing/device-mockup";
=======
import { ShotFrame } from "@/components/landing/shot";
>>>>>>> origin/main
import { Showcase } from "@/components/landing/showcase";
import { MetalSymbol } from "@/components/metal-logo";
import { SiteHeader } from "@/components/landing/site-header";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: APP_NAME,
  description:
    "Spelidé, spelare och planering på ett ställe, så att alla drar åt samma håll.",
};

// The public start page. Signed-out visitors see it at "/" (lib/supabase/proxy.ts
// rewrites there); signed-in members land on their clubs as before. Pictures
// are real screenshots of the demo club with made-up players.

const PARTS: { title: string; body: string }[] = [
  { title: "Taktik", body: "Uppställning och taktiktavla." },
  { title: "Scouting", body: "Spelare utanför truppen." },
  { title: "Träning", body: "Närvaro, fys och tillgänglighet." },
  { title: "Match", body: "Utvärdering och motståndare." },
  { title: "Säsong", body: "Planering och utvärdering." },
];


export default function LandingPage() {
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      {/* The same slow movement in the background as inside the app. */}
      <AmbientBackground />
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6">
        <section className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[11fr_13fr] lg:gap-12 lg:py-20">
          <div className="flex max-w-xl flex-col items-start gap-5">
            <MetalSymbol className="-ml-2 h-24 w-24 sm:h-32 sm:w-32" />
            <h1 className="text-4xl leading-[1.1] font-bold text-balance sm:text-5xl lg:text-[2.75rem]">
              {t("landing.title", "Hela föreningen, samma röda tråd.")}
            </h1>
            <p className="text-lg text-muted">
              {t(
                "landing.lead",
                "Spelidé, spelare och planering på ett ställe, så att alla drar åt samma håll.",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
              <Link
                href="/kom-igang"
                className="inline-flex min-h-12 items-center rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
              >
                {t("landing.cta.start", "Skapa en klubb")}
              </Link>
              <Link
                href="/sa-fungerar-det"
                className="inline-flex min-h-12 items-center font-semibold text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                {t("landing.cta.how", "Så fungerar det")}
              </Link>
            </div>
          </div>
          <div className="shot-parallax-hero hidden sm:block xl:-mr-8 min-[1400px]:-mr-28">
            <Showcase />
          </div>
          <DeviceShot
            device="iphone"
            name="hem-mobil"
            alt="Hem i telefonen: truppens snitt, matcher, träning, planen, scouting och klubben som rutor."
            width={780}
            height={1688}
            sizes="16rem"
            eager
            className="shot-parallax mx-auto w-full max-w-[16rem] sm:hidden"
          />
        </section>

        <section
          aria-labelledby="why-heading"
          className="grid gap-8 border-t border-border py-14 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-12"
        >
          <div className="flex max-w-md flex-col gap-3">
            <h2 id="why-heading" className="text-2xl font-semibold sm:text-3xl">
              {t("landing.why.title", "Samma trupp, olika bilder")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.why.body",
                "Alla i klubben ser laget från sitt håll. Regia ger er ett gemensamt underlag att utgå från.",
              )}
            </p>
          </div>
          <div className="flex max-w-2xl flex-col gap-4 lg:pt-1">
            <p className="text-xl leading-snug font-semibold text-balance sm:text-2xl">
              {t(
                "landing.why.statement",
                "Ibland är det inte spelarna som är problemet, utan spelidén.",
              )}
            </p>
            <p className="text-muted">
              {t(
                "landing.why.answer",
                "Regia visar båda sidorna.",
              )}
            </p>
          </div>
        </section>

        <section aria-labelledby="steps-heading" className="border-t border-border py-14 sm:py-20">
          <h2 id="steps-heading" className="text-2xl font-semibold sm:text-3xl">
            {t("landing.steps.title", "Så går det till")}
          </h2>
          <div className="mt-10 flex flex-col gap-16 sm:mt-12 sm:gap-24">
            <Step
              title={t("landing.steps.0.title", "Spelidén")}
              body={t(
                "landing.steps.0.body",
                "Beskriv hur ni vill spela. Varje position får en kravprofil.",
              )}
            >
<<<<<<< HEAD
              <DeviceShot
                device="ipad"
                name="kravprofil-ipad"
                alt="Kravprofil per position i surfplattan: vilka egenskaper som är viktiga eller bra för målvakt, mittback och ytterback."
                width={2388}
                height={1668}
                sizes="(min-width: 768px) 55vw, 130vw"
                className="device-bleed shot-parallax"
=======
              <ShotFrame
                name="kravprofil"
                alt="Kravprofil per position: vilka egenskaper som är viktiga eller bra för målvakt, mittback och ytterback."
                width={1920}
                height={1200}
                zoom={{ x: 140, y: 345, w: 680, h: 410 }}
                className="shot-parallax"
>>>>>>> origin/main
              />
            </Step>
            <Step
              reverse
              title={t("landing.steps.1.title", "Bedömningen")}
              body={t(
                "landing.steps.1.body",
                "Varje ledare bedömer spelarna mot kravprofilen, var för sig och i telefonen.",
              )}
            >
              <DeviceShot
                device="iphone"
                name="spelarkort"
                alt="Spelarkortet i telefonen: betyg per egenskap, ditt betyg bredvid stabens snitt."
                width={780}
                height={1600}
                sizes="16rem"
                className="shot-parallax mx-auto w-full max-w-[16rem]"
              />
            </Step>
            <Step
              title={t("landing.steps.2.title", "Helheten")}
              body={t(
                "landing.steps.2.body",
                "Se var truppen och spelidén möts, och var de inte gör det.",
              )}
            >
              <DeviceShot
                device="macbook"
                name="datahub"
                alt="Planen och laget: spelarna på planen, lagets profil i ett diagram och fakta om truppen."
                width={1920}
                height={1200}
<<<<<<< HEAD
                sizes="(min-width: 768px) 55vw, 150vw"
                className="device-bleed shot-parallax"
=======
                zoom={{ x: 90, y: 200, w: 560, h: 380 }}
                className="shot-parallax"
>>>>>>> origin/main
              />
            </Step>
          </div>
        </section>

        <section aria-labelledby="parts-heading" className="grid gap-8 border-t border-border py-14 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-12">
          <div className="flex max-w-md flex-col gap-3">
            <h2 id="parts-heading" className="text-2xl font-semibold sm:text-3xl">
              {t("landing.parts.title", "Fler delar när ni behöver dem")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.parts.body",
                "Slå på det klubben behöver.",
              )}
            </p>
          </div>
          <dl className="grid sm:grid-cols-2 sm:gap-x-10">
            {PARTS.map((part, i) => (
              <div key={part.title} className="border-b border-border py-4">
                <dt className="font-semibold">{t(`landing.parts.${i}.title`, part.title)}</dt>
                <dd className="mt-0.5 text-sm text-muted">{t(`landing.parts.${i}.body`, part.body)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="grid gap-8 border-t border-border py-14 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-12">
          <div className="flex max-w-md flex-col gap-3">
            <h2 className="text-2xl font-semibold sm:text-3xl">{t("landing.end.title", "Kom igång")}</h2>
            <p className="text-muted">
              {t(
                "landing.end.body",
                "Skapa klubben och börja med spelidén.",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
              <Link
                href="/kom-igang"
                className="inline-flex min-h-12 items-center rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
              >
                {t("landing.cta.start", "Skapa en klubb")}
              </Link>
              <Link
                href="/logga-in"
                className="inline-flex min-h-12 items-center font-semibold text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                {t("landing.nav.login", "Logga in")}
              </Link>
            </div>
          </div>
          <div className="flex max-w-xl flex-col gap-3 lg:pt-2">
            <h3 className="font-semibold">{t("landing.data.title", "Klubbens uppgifter är klubbens")}</h3>
            <p className="text-muted">
              {t(
                "landing.data.body",
                "Exportera eller radera allt när ni vill.",
              )}{" "}
              <Link href="/integritet" className="font-medium text-primary-ink underline">
                {t("landing.data.link", "Läs om integritet")}
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

function Step({
  title,
  body,
  reverse = false,
  children,
}: {
  title: string;
  body: string;
  reverse?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid items-center gap-8 md:grid-cols-[2fr_3fr] md:gap-12">
      <div className={`flex max-w-md flex-col gap-3 ${reverse ? "md:order-2" : ""}`}>
        <h3 className="text-xl font-semibold sm:text-2xl">{title}</h3>
        <p className="text-muted">{body}</p>
      </div>
      <div className={reverse ? "md:order-1" : ""}>{children}</div>
    </div>
  );
}
