import type { Metadata } from "next";
import Link from "next/link";
import { AmbientBackground } from "@/components/ambient-background";
import { ContactForm } from "@/components/landing/contact-form";
import { FeatureShowcase } from "@/components/landing/feature-showcase";
import { MetalWordmark } from "@/components/metal-logo";
import { SiteHeader } from "@/components/landing/site-header";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: APP_NAME,
  description:
    "Klubbens sportsliga arbete, samlat.",
};

// The public start page. Signed-out visitors see it at "/" (lib/supabase/proxy.ts
// rewrites there); signed-in members land on their clubs as before. Pictures
// are real screenshots of the demo club with made-up players.

export default function LandingPage() {
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      {/* The same slow movement in the background as inside the app. */}
      <AmbientBackground />
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6">
        {/* The first screen: only the wordmark, the heading and a soft arrow
            down to the app's parts (TJ, 2026-12-23). The window's height minus the top bar. */}
        <section className="relative flex min-h-[calc(100svh-3.85rem)] flex-col items-center justify-center gap-6 pt-10 pb-28 [&>h1]:mt-4 text-center">
          <MetalWordmark height={150} />
          <h1 className="max-w-2xl text-3xl leading-[1.15] font-bold text-balance sm:text-4xl lg:text-5xl">
            {t("landing.title", "Klubbens sportsliga arbete, samlat.")}
          </h1>
          <a
            href="#funktioner"
            aria-label={t("landing.scroll", "Visa delarna i appen")}
            className="scroll-hint absolute bottom-8 left-1/2 inline-flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-7 w-7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </a>
        </section>

        <section
          id="funktioner"
          aria-labelledby="features-heading"
          className="flex scroll-mt-6 flex-col gap-8 pt-6 pb-20"
        >
          <h2 id="features-heading" className="sr-only">
            {t("landing.features.title", "Delarna i Regia")}
          </h2>
          <FeatureShowcase />
        </section>

        {/* Clubs come in by invitation for now (TJ, 2026-12-23): no "Skapa klubb",
            a contact form instead. Requests are read under /forfragningar. */}
        <section
          id="kontakt"
          aria-labelledby="contact-heading"
          className="grid scroll-mt-6 gap-10 border-t border-border py-20 lg:grid-cols-[5fr_7fr] lg:gap-12"
        >
          <div className="flex max-w-md flex-col gap-3">
            <h2 id="contact-heading" className="text-2xl font-semibold sm:text-3xl">
              {t("landing.contact.title", "Kontakta oss")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.contact.body",
                "Vi tar in ett fåtal föreningar i taget. Berätta om er, så hör vi av oss.",
              )}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link
                href="/logga-in"
                className="inline-flex min-h-12 items-center font-semibold text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                {t("landing.nav.login", "Logga in")}
              </Link>
              <Link
                href="/sa-fungerar-det"
                className="inline-flex min-h-12 items-center font-semibold text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                {t("landing.cta.how", "Så fungerar det")}
              </Link>
            </div>
            <div className="mt-6 flex flex-col gap-2 border-t border-border pt-6">
              <h3 className="font-semibold">{t("landing.data.title", "Klubbens uppgifter är klubbens")}</h3>
              <p className="text-muted">
                {t("landing.data.body", "Exportera eller radera allt när ni vill.")}{" "}
                <Link href="/integritet" className="font-medium text-primary-ink underline">
                  {t("landing.data.link", "Läs om integritet")}
                </Link>
              </p>
            </div>
          </div>
          <div className="flex max-w-xl flex-col gap-4">
            <ContactForm
              copy={{
                name: t("landing.contact.name", "Namn"),
                email: t("landing.contact.email", "E-post"),
                club: t("landing.contact.club", "Förening"),
                clubHint: t("landing.contact.clubHint", "Föreningen och gärna laget, till exempel Exempel IF, herr A."),
                message: t("landing.contact.message", "Vad vill ni använda Regia till?"),
                messageHint: t(
                  "landing.contact.messageHint",
                  "Till exempel nivå, hur många ledare ni är och vad ni vill få bättre koll på.",
                ),
                send: t("landing.contact.send", "Skicka"),
                sending: t("landing.contact.sending", "Skickar …"),
                sent: t("landing.contact.sent", "Tack! Vi har fått ditt meddelande och hör av oss."),
              }}
            />
            <p className="text-sm text-muted">
              {t(
                "landing.contact.privacy",
                "Vi använder uppgifterna bara för att svara dig och raderar dem när ärendet är klart.",
              )}{" "}
              <Link href="/integritet#kontakt" className="font-medium text-primary-ink underline">
                {t("landing.contact.privacyLink", "Integritet")}
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
