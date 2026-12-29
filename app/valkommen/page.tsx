import type { Metadata } from "next";
import Link from "next/link";
import { AmbientBackground } from "@/components/ambient-background";
import { ContactForm } from "@/components/landing/contact-form";
import { AreaShowcase } from "@/components/landing/area-showcase";
import { PhoneShowcase } from "@/components/landing/phone-showcase";
import { MetalWordmark } from "@/components/metal-logo";
import { SiteHeader } from "@/components/landing/site-header";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: APP_NAME,
  description:
    "Planen och kontoret i samma verktyg: truppen, träningen, styrelsen och ekonomin.",
};

// The public start page. Signed-out visitors see it at "/" (lib/supabase/proxy.ts
// rewrites there); signed-in members land on their clubs as before. Pictures
// are real screenshots of the demo club with made-up players.

export default function LandingPage() {
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      {/* The same slow movement in the background as inside the app. */}
      <AmbientBackground />
      <SiteHeader plain reveal />
      {/* Without JavaScript the menu never waits for a first move. */}
      <noscript>
        <style>{`.site-header[data-hidden]{opacity:1;transform:none;pointer-events:auto}`}</style>
      </noscript>

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6">
        {/* The first screen: the logo alone and a soft arrow down (TJ,
            2026-12-29: no heading under it). The heading is for screen readers. */}
        <section className="relative flex min-h-svh flex-col items-center justify-center pt-10 pb-28 text-center">
          <h1 className="sr-only">{APP_NAME}</h1>
          <div className="hero-fade">
            <MetalWordmark height={150} />
          </div>
          <a
            href="#funktioner"
            aria-label={t("landing.scroll", "Visa Planen och Kontoret")}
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
          className="flex scroll-mt-20 flex-col gap-8 pt-6 pb-20"
        >
          <h2 id="features-heading" className="sr-only">
            {t("landing.features.title", "Planen och Kontoret")}
          </h2>
          <AreaShowcase />
          {/* The phone, the next thing after the computer (TJ, 2026-12-29). */}
          <div className="pt-10 sm:pt-16">
            <PhoneShowcase />
          </div>
        </section>

        {/* Clubs come in by invitation for now (TJ, 2026-12-23): no "Skapa klubb",
            a contact form instead. Requests are read under /admin/forfragningar. */}
        <section
          id="kontakt"
          aria-labelledby="contact-heading"
          className="grid scroll-mt-20 gap-8 border-t border-border py-16 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-x-12 lg:gap-y-8"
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
          </div>

          {/* On phones the form comes right after the heading; on computers it
              stands to the right of both text blocks. */}
          <div className="flex w-full max-w-xl flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="glass rounded-2xl p-4 sm:p-6">
              <ContactForm
                copy={{
                  name: t("landing.contact.name", "Namn"),
                  email: t("landing.contact.email", "E-post"),
                  club: t("landing.contact.club", "Förening"),
                  clubHint: t("landing.contact.clubHint", "Gärna med laget, till exempel Exempel IF P15."),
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
            </div>
            <p className="px-1 text-sm text-muted">
              {t(
                "landing.contact.privacy",
                "Vi använder uppgifterna bara för att svara dig och raderar dem när ärendet är klart.",
              )}{" "}
              <Link href="/integritet#kontakt" className="font-medium text-primary-ink underline">
                {t("landing.contact.privacyLink", "Integritet")}
              </Link>
            </p>
          </div>

          <div className="flex max-w-md flex-col gap-2 border-t border-border pt-6 lg:col-start-1 lg:row-start-2 lg:self-end">
            <h3 className="font-semibold">{t("landing.data.title", "Klubbens uppgifter är klubbens")}</h3>
            <p className="text-muted">
              {t("landing.data.body", "Exportera eller radera allt när ni vill.")}{" "}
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
