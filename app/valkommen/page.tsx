import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ShotFrame } from "@/components/landing/shot";
import { Showcase } from "@/components/landing/showcase";
import { MetalSymbol } from "@/components/metal-logo";
import { SiteHeader } from "@/components/landing/site-header";
import { APP_FULL_NAME, APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: `${APP_NAME} – ${APP_FULL_NAME}`,
  description:
    "Regia samlar tränare, sportchef och klubbledning kring samma underlag: hur ni vill spela, vad spelarna kan och hur väl det passar ihop.",
};

// The public start page. Signed-out visitors see it at "/" (lib/supabase/proxy.ts
// rewrites there); signed-in members land on their clubs as before. Pictures
// are real screenshots of the demo club with made-up players.

const PARTS: { title: string; body: string }[] = [
  { title: "Taktik", body: "Uppställning, roller och en taktiktavla för rörelser och ytor." },
  { title: "Scouting", body: "Spelare utanför truppen, från första intryck till aktuell för värvning." },
  { title: "Träning", body: "Närvaro, fysiska värden och vilka som är tillgängliga." },
  { title: "Match", body: "Matchutvärdering mot spelidén och liverapport om motståndaren." },
  { title: "Säsong", body: "Säsongsplan, utvärdering och nästa säsongs trupp." },
];

// Who the product is for: the people who make the sporting decisions.
const ROLES: { title: string; body: string }[] = [
  {
    title: "Tränare och ledarstab",
    body: "Bedömer spelarna, ställer upp laget och utvärderar matcherna mot spelidén.",
  },
  {
    title: "Sportchef",
    body: "Håller ihop spelidé, trupp och scouting, och planerar inför kommande säsonger.",
  },
  {
    title: "Styrelse och klubbledning",
    body: "Anger klubbens mål för truppen, med anteckningar som bara styrelsen ser, och följer helheten.",
  },
];

export default function LandingPage() {
  return (
    <div data-site="regia" className="flex flex-1 flex-col overflow-x-clip">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6">
        <section className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[11fr_13fr] lg:gap-12 lg:py-20">
          <div className="flex max-w-xl flex-col items-start gap-5">
            <MetalSymbol className="-ml-2 h-24 w-24 sm:h-32 sm:w-32" />
            <p className="text-sm font-semibold text-muted">{APP_FULL_NAME}</p>
            <h1 className="-mt-2 text-4xl leading-[1.1] font-bold text-balance sm:text-5xl lg:text-[2.75rem]">
              {t("landing.title", "Spelidén, spelarna och truppen i samma bild.")}
            </h1>
            <p className="text-lg text-muted">
              {t(
                "landing.lead",
                "Regia samlar tränare, sportchef och klubbledning kring samma underlag: hur ni vill spela, vad spelarna kan och hur väl det passar ihop.",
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
          <div className="shot-parallax-hero hidden sm:block lg:-mr-16 xl:-mr-28">
            <Showcase />
          </div>
          <ShotFrame
            phone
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
                "Tränaren ser spelarna varje vecka. Sportchefen ser helheten och nästa säsong. Styrelsen ser klubbens mål. Alla har rätt utifrån sitt perspektiv, men utan ett gemensamt underlag blir samtalet om truppen lätt åsikt mot åsikt.",
              )}
            </p>
          </div>
          <div className="flex max-w-2xl flex-col gap-4 lg:pt-1">
            <p className="text-xl leading-snug font-semibold text-balance sm:text-2xl">
              {t(
                "landing.why.statement",
                "När laget inte spelar som det är tänkt är det inte säkert att spelarna är problemet. Ibland passar spelidén inte de spelare ni har.",
              )}
            </p>
            <p className="text-muted">
              {t(
                "landing.why.answer",
                "Regia hjälper er att pröva båda sidorna: vad spelidén kräver, vad truppen faktiskt har och var de möts.",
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
              title={t("landing.steps.0.title", "Beskriv hur ni vill spela")}
              body={t(
                "landing.steps.0.body",
                "Formulera spelidén för laget och för varje position, steg för steg eller med egna ord. Den blir en kravprofil: de egenskaper som betyder mest på varje plats. Sportchef och styrelse kan lägga till sina mål för truppen.",
              )}
            >
              <ShotFrame
                name="kravprofil"
                alt="Kravprofil per position: vilka egenskaper som är viktiga eller bra för målvakt, mittback och ytterback."
                width={1920}
                height={1200}
                zoom={{ x: 120, y: 250, w: 660, h: 420 }}
                className="shot-parallax"
              />
            </Step>
            <Step
              reverse
              title={t("landing.steps.1.title", "Bedöm spelarna var för sig")}
              body={t(
                "landing.steps.1.body",
                "Varje ledare bedömer spelarna i telefonen, mot positionens kravprofil och på en skala från 1 till 10. Andra ser din bedömning först när du har skickat in den, så att ingen påverkas på vägen. Spelare du inte har sett tillräckligt hoppar du över.",
              )}
            >
              <ShotFrame
                phone
                name="spelarkort"
                alt="Spelarkortet i telefonen: betyg per egenskap, ditt betyg bredvid stabens snitt."
                width={780}
                height={1600}
                sizes="17rem"
                className="shot-parallax mx-auto w-full max-w-[17rem]"
              />
            </Step>
            <Step
              title={t("landing.steps.2.title", "Se var truppen och spelidén möts")}
              body={t(
                "landing.steps.2.body",
                "Omdömena läggs ihop till en gemensam bild. Ni ser laget på planen, var det finns gott om alternativ och var de saknas, och vilka områden som är starkast och svagast. Det blir underlaget när ni planerar träning och rekrytering, eller när spelidén behöver justeras.",
              )}
            >
              <ShotFrame
                name="datahub"
                alt="Planen och laget: spelarna på planen, lagets profil i ett diagram och fakta om truppen."
                width={1920}
                height={1200}
                zoom={{ x: 90, y: 200, w: 540, h: 400 }}
                className="shot-parallax"
              />
            </Step>
          </div>
        </section>

        <section aria-labelledby="roles-heading" className="border-t border-border py-14 sm:py-20">
          <h2 id="roles-heading" className="max-w-xl text-2xl font-semibold text-balance sm:text-3xl">
            {t("landing.roles.title", "För dem som fattar de sportsliga besluten")}
          </h2>
          <dl className="mt-8 grid gap-x-10 sm:grid-cols-3">
            {ROLES.map((role, i) => (
              <div key={role.title} className="border-t border-border py-4">
                <dt className="font-semibold">{t(`landing.roles.${i}.title`, role.title)}</dt>
                <dd className="mt-1 text-muted">{t(`landing.roles.${i}.body`, role.body)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 max-w-2xl text-muted">
            {t(
              "landing.roles.more",
              "Scouter, analytiker, fystränare och medicinsk personal har egna delar. Var och en ser det som rör den egna rollen, och en admin bestämmer vem som ser vad.",
            )}
          </p>
        </section>

        <section aria-labelledby="parts-heading" className="grid gap-8 border-t border-border py-14 sm:py-20 lg:grid-cols-[5fr_7fr] lg:gap-12">
          <div className="flex max-w-md flex-col gap-3">
            <h2 id="parts-heading" className="text-2xl font-semibold sm:text-3xl">
              {t("landing.parts.title", "Fler delar när ni behöver dem")}
            </h2>
            <p className="text-muted">
              {t(
                "landing.parts.body",
                "Spelidén, bedömningen och truppen ingår alltid. Resten slår klubben på när det behövs, och av igen om det inte används.",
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
            <h2 className="text-2xl font-semibold sm:text-3xl">{t("landing.end.title", "Börja med spelidén")}</h2>
            <p className="text-muted">
              {t(
                "landing.end.body",
                "Skapa klubben, beskriv hur ni vill spela, lägg in spelarna för hand eller från en lista och bjud in ledarna. Det mesta går att fylla i senare.",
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
                "Klubben kan när som helst exportera allt eller radera klubben helt.",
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
