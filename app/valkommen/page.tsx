import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  DeviceStage,
  Laptop,
  Phone,
  Tablet,
} from "@/components/landing/devices";
import { Shot } from "@/components/landing/shot";
import { Showcase } from "@/components/landing/showcase";
import { SiteHeader } from "@/components/landing/site-header";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: `${APP_NAME} – bedöm truppen tillsammans`,
  description:
    "Tränare, sportchef och styrelse bedömer spelarna var för sig, mot klubbens spelidé. Appen lägger ihop omdömena till en bild av truppen.",
};

// The public start page. Signed-out visitors see it at "/" (lib/supabase/proxy.ts
// rewrites there); signed-in members land on their clubs as before. Pictures
// are real screenshots of the demo club with made-up players.

const PARTS: { title: string; body: string }[] = [
  { title: "Taktik", body: "Taktiktavla med uppställning och roller." },
  {
    title: "Scouting",
    body: "Tavla och rapporter för spelare utanför truppen.",
  },
  {
    title: "Träning",
    body: "Närvaro, fysiska värden och vem som är tillgänglig.",
  },
  { title: "Match", body: "Matchutvärdering och liverapport om motståndaren." },
  {
    title: "Säsong",
    body: "Säsongsplan, utvärdering och nästa säsongs trupp.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex flex-1 flex-col overflow-x-clip">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6">
        <section className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[5fr_7fr] lg:gap-12 lg:py-20">
          <div className="flex max-w-xl flex-col items-start gap-5">
            <h1 className="text-4xl leading-[1.1] font-bold sm:text-5xl">
              {t("landing.title", "Bedöm truppen tillsammans.")}
            </h1>
            <p className="text-lg text-muted">
              {t(
                "landing.lead",
                "Tränare, sportchef och styrelse bedömer spelarna var för sig, mot klubbens egen spelidé. Appen lägger ihop omdömena, så att ni ser samma sak när ni pratar trupp.",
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
          <div className="hidden sm:block lg:-mr-16 xl:-mr-28">
            <Showcase />
          </div>
          <DeviceStage className="sm:hidden">
            <Phone className="mx-auto w-full max-w-[16rem]">
              <Shot
                name="hem-mobil"
                alt="Hem i telefonen: truppens snitt, matcher, träning, planen, scouting och klubben som rutor."
                width={780}
                height={1688}
                sizes="16rem"
                eager
                className="block h-auto w-full"
              />
            </Phone>
          </DeviceStage>
        </section>

        <section
          aria-labelledby="steps-heading"
          className="border-t border-border py-14 sm:py-20"
        >
          <h2 id="steps-heading" className="text-sm font-semibold text-muted">
            {t("landing.steps.title", "Så går det till")}
          </h2>
          <div className="mt-8 flex flex-col gap-16 sm:gap-24">
            <Step
              title={t("landing.steps.0.title", "Först spelidén")}
              body={t(
                "landing.steps.0.body",
                "Beskriv hur laget vill spela, i stort och för varje position, steg för steg eller med egna ord. Av spelidén blir en kravprofil: de egenskaper som betyder mest på varje plats i laget.",
              )}
            >
              <DeviceStage>
                <Tablet className="mx-auto w-full max-w-[22rem]">
                  <Shot
                    name="kravprofil-surfplatta"
                    alt="Kravprofil per position på en surfplatta: vilka egenskaper som är viktiga eller bra för målvakt, mittback och fler positioner."
                    width={1230}
                    height={1770}
                    sizes="22rem"
                    className="block h-auto w-full"
                  />
                </Tablet>
              </DeviceStage>
            </Step>
            <Step
              reverse
              title={t("landing.steps.1.title", "Sedan bedömer var och en")}
              body={t(
                "landing.steps.1.body",
                "Varje ledare bedömer spelarna i telefonen, på en skala från 1 till 10. Andra ledare ser din bedömning först när du har skickat in den. Har du inte sett en spelare tillräckligt hoppar du över den.",
              )}
            >
              <DeviceStage>
                <Phone className="mx-auto w-full max-w-[17rem]">
                  <Shot
                    name="spelarkort"
                    alt="Spelarkortet i telefonen: betyg per egenskap, ditt betyg bredvid stabens snitt."
                    width={780}
                    height={1600}
                    sizes="17rem"
                    className="block h-auto w-full"
                  />
                </Phone>
              </DeviceStage>
            </Step>
            <Step
              title={t(
                "landing.steps.2.title",
                "Till sist samma bild av truppen",
              )}
              body={t(
                "landing.steps.2.body",
                "Omdömena läggs ihop. Ni ser laget på planen, var det finns gott om alternativ och var de saknas, och inom vilka områden laget är starkast och svagast.",
              )}
            >
              <DeviceStage>
                <Laptop>
                  <Shot
                    name="datahub"
                    alt="Planen och laget: spelarna på planen, lagets profil i ett diagram och fakta om truppen."
                    width={1920}
                    height={1200}
                    className="block h-auto w-full"
                  />
                </Laptop>
              </DeviceStage>
            </Step>
          </div>
        </section>

        <section
          aria-labelledby="parts-heading"
          className="grid gap-8 border-t border-border py-14 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-12"
        >
          <div className="flex max-w-md flex-col gap-3">
            <h2
              id="parts-heading"
              className="text-2xl font-semibold sm:text-3xl"
            >
              {t("landing.parts.title", "Resten väljer klubben själv")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.parts.body",
                "Bedömningen, spelidén och truppen finns alltid med. Övriga delar slår ni på när ni behöver dem, och av igen om ni inte använder dem.",
              )}
            </p>
          </div>
          <dl className="grid sm:grid-cols-2 sm:gap-x-10">
            {PARTS.map((part, i) => (
              <div key={part.title} className="border-b border-border py-4">
                <dt className="font-semibold">
                  {t(`landing.parts.${i}.title`, part.title)}
                </dt>
                <dd className="mt-0.5 text-sm text-muted">
                  {t(`landing.parts.${i}.body`, part.body)}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="grid gap-8 border-t border-border py-14 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-12">
          <div className="flex max-w-md flex-col gap-3">
            <h2 className="text-2xl font-semibold sm:text-3xl">
              {t("landing.end.title", "Kom igång med er klubb")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.end.body",
                "Skapa klubben, lägg in spelarna för hand eller från en lista och bjud in ledarna. Det mesta kan fyllas i senare.",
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
            <h3 className="font-semibold">
              {t("landing.data.title", "Klubbens uppgifter är klubbens")}
            </h3>
            <p className="text-muted">
              {t(
                "landing.data.body",
                "Varje person ser det som rör deras roll, och en admin bestämmer vem som ser vad. Klubben kan när som helst exportera allt eller radera klubben.",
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
      <div
        className={`flex max-w-md flex-col gap-3 ${reverse ? "md:order-2" : ""}`}
      >
        <h3 className="text-2xl font-semibold sm:text-3xl">{title}</h3>
        <p className="text-muted">{body}</p>
      </div>
      <div className={reverse ? "md:order-1" : ""}>{children}</div>
    </div>
  );
}
