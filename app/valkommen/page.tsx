import type { Metadata } from "next";
import Link from "next/link";
import { AmbientBackground } from "@/components/ambient-background";
import { DeviceShot } from "@/components/landing/device-mockup";
import { RoleShowcase } from "@/components/landing/role-showcase";
import { LANDING_ROLES } from "@/components/landing/roles";
import { Showcase } from "@/components/landing/showcase";
import { MetalSymbol } from "@/components/metal-logo";
import { SiteHeader } from "@/components/landing/site-header";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: APP_NAME,
  description:
    "Spelidé, trupp, bedömningar, scouting och matcher. Var och en arbetar med sin del, och alla ser samma helhet.",
};

// The public start page. Signed-out visitors see it at "/" (lib/supabase/proxy.ts
// rewrites there); signed-in members land on their clubs as before. Pictures
// are real screenshots of the demo club with made-up players.

// Two versions of the page while TJ chooses: "short" lets the visitor pick a
// role and see that role's part of the app; "long" shows every role in turn.
const VERSION: "short" | "long" =
  process.env.NEXT_PUBLIC_LANDING_VERSION === "long" ? "long" : "short";

export default function LandingPage() {
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      {/* The same slow movement in the background as inside the app. */}
      <AmbientBackground />
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6">
        {VERSION === "short" ? (
          <>
            <section className="grid items-center gap-14 py-14 sm:py-16 lg:py-20">
              <div className="flex max-w-xl flex-col items-start gap-6">
                <MetalSymbol className="-ml-2 h-24 w-24 sm:h-32 sm:w-32" />
                <h1 className="text-4xl leading-[1.1] font-bold text-balance sm:text-5xl lg:text-[2.75rem]">
                  {t("landing.title", "Klubbens sportsliga arbete, samlat.")}
                </h1>
                <p className="text-lg text-muted">
                  {t(
                    "landing.lead",
                    "Spelidé, trupp, bedömningar, scouting och matcher. Var och en arbetar med sin del, och alla ser samma helhet.",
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
            </section>

            <section
              aria-labelledby="roles-heading"
              className="flex flex-col gap-8 pb-20"
            >
              <h2 id="roles-heading" className="sr-only">
                {t("landing.roles.title", "Vad varje roll gör i Regia")}
              </h2>
              <RoleShowcase />
            </section>
          </>
        ) : (
          <>
            <section className="grid items-center gap-14 py-14 sm:py-16 lg:grid-cols-[11fr_13fr] lg:gap-12 lg:py-20">
              <div className="flex max-w-xl flex-col items-start gap-6">
                <MetalSymbol className="-ml-2 h-24 w-24 sm:h-32 sm:w-32" />
                <h1 className="text-4xl leading-[1.1] font-bold text-balance sm:text-5xl lg:text-[2.75rem]">
                  {t("landing.title", "Klubbens sportsliga arbete, samlat.")}
                </h1>
                <p className="text-lg text-muted">
                  {t(
                    "landing.lead",
                    "Spelidé, trupp, bedömningar, scouting och matcher. Var och en arbetar med sin del, och alla ser samma helhet.",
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
              aria-labelledby="roles-heading"
              className="border-t border-border py-20"
            >
              <h2
                id="roles-heading"
                className="text-2xl font-semibold sm:text-3xl"
              >
                {t("landing.roles.title", "Vad varje roll gör i Regia")}
              </h2>
              <div className="mt-12 flex flex-col gap-20 sm:gap-24">
                {LANDING_ROLES.map((role, i) => (
                  <div
                    key={role.key}
                    className="grid items-center gap-8 md:grid-cols-[2fr_3fr] md:gap-12"
                  >
                    <div
                      className={`flex max-w-md flex-col gap-4 ${i % 2 ? "md:order-2" : ""}`}
                    >
                      <h3 className="text-xl font-semibold sm:text-2xl">
                        {t(`landing.roles.${role.key}.name`, role.name)}
                      </h3>
                      <ul className="flex flex-col gap-2">
                        {role.points.map((point, j) => (
                          <li
                            key={point}
                            className="border-l-2 border-primary pl-3 text-muted"
                          >
                            {t(`landing.roles.${role.key}.${j}`, point)}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className={i % 2 ? "md:order-1" : ""}>
                      <DeviceShot
                        device="macbook"
                        name={role.shot.name}
                        alt={role.shot.alt}
                        width={role.shot.width}
                        height={role.shot.height}
                        sizes="(min-width: 768px) 55vw, 150vw"
                        className="device-bleed shot-parallax"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        <section className="grid gap-10 border-t border-border py-20 lg:grid-cols-[5fr_7fr] lg:gap-12">
          <div className="flex max-w-md flex-col gap-3">
            <h2 className="text-2xl font-semibold sm:text-3xl">
              {t("landing.end.title", "Kom igång")}
            </h2>
            <p className="text-muted">
              {t("landing.end.body", "Skapa klubben och börja med spelidén.")}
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
            <h3 className="font-semibold">
              {t("landing.data.title", "Klubbens uppgifter är klubbens")}
            </h3>
            <p className="text-muted">
              {t(
                "landing.data.body",
                "Exportera eller radera allt när ni vill.",
              )}{" "}
              <Link
                href="/integritet"
                className="font-medium text-primary-ink underline"
              >
                {t("landing.data.link", "Läs om integritet")}
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
