import type { Metadata } from "next";
import Link from "next/link";
import { AmbientBackground } from "@/components/ambient-background";
import { SiteHeader } from "@/components/landing/site-header";
import { DeviceShot, type Device } from "@/components/landing/device-mockup";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: `Så fungerar det – ${APP_NAME}`,
  description: "Från spelidé till trupp: hur Regia fungerar och vad varje del gör.",
};

// The deeper page behind the start page: one short section per part of the app.

// MacBook for overviews, iPad for detailed views, iPhone for what is done in the phone.
type Picture = { name: string; alt: string; width: number; height: number; device: Device };
type Section = { id: string; title: string; body: string; points: string[]; picture?: Picture };

const SECTIONS: Section[] = [
  {
    id: "spelide",
    title: "Spelidén",
    body: "Allt börjar med hur klubben vill spela. Beskriv spelidén steg för steg eller med egen text, för laget i stort och för varje position.",
    points: [
      "En kravprofil per position: de egenskaper som betyder mest just där.",
      "Sportchef, styrelse och tränare kan lägga till sina mål för truppen.",
      "Varje del kan visas för alla eller bara för samma nivå, till exempel styrelsen.",
    ],
<<<<<<< HEAD
    picture: { name: "kravprofil-ipad", alt: "Kravprofil per position i surfplattan: vilka egenskaper som är viktiga eller bra för målvakt, mittback och ytterback.", width: 2388, height: 1668, device: "ipad" },
=======
    picture: { name: "kravprofil", alt: "Kravprofil per position: vilka egenskaper som är viktiga eller bra för målvakt, mittback och ytterback.", width: 1920, height: 1200, zoom: { x: 140, y: 345, w: 680, h: 410 } },
>>>>>>> origin/main
  },
  {
    id: "bedomning",
    title: "Bedömningen",
    body: "Varje ledare bedömer spelarna på egen hand, på en skala från 1 till 10. Med en kravprofil frågar spelarkortet efter positionens egna egenskaper.",
    points: [
      "Ange var spelaren passar: naturlig, funkar bra eller kan spela.",
      "Hoppa över en spelare du inte har sett tillräckligt.",
      "Andra ledare ser din bedömning först när du har skickat in den.",
    ],
    picture: { name: "spelarkort", alt: "Spelarkortet i telefonen: betyg per egenskap, ditt betyg bredvid stabens snitt.", width: 780, height: 1600, device: "iphone" },
  },
  {
    id: "trupp",
    title: "Truppen och datan",
    body: "Lagbilden visar hela truppen på planen, färgad efter bedömningen. Datahub samlar siffrorna om alla spelare.",
    points: [
      "Se var det finns gott om alternativ och var de saknas.",
      "Filtrera och sök bland spelarna.",
      "Ålder och, för klubbar som har det, kontraktens slut.",
    ],
<<<<<<< HEAD
    picture: { name: "datahub", alt: "Planen och laget: spelarna på planen, lagets profil i ett diagram och fakta om truppen.", width: 1920, height: 1200, device: "macbook" },
=======
    picture: { name: "datahub", alt: "Planen och laget: spelarna på planen, lagets profil i ett diagram och fakta om truppen.", width: 1920, height: 1200, zoom: { x: 90, y: 200, w: 560, h: 380 } },
>>>>>>> origin/main
  },
  {
    id: "taktik",
    title: "Taktik",
    body: "Laguppställning med roller och avbytare utifrån spelidén, och en taktiktavla där ni ritar löpningar, passningar och ytor steg för steg.",
    points: ["Planen till vänster, spelarna och deras roller i en tabell bredvid."],
    picture: { name: "taktik-ipad", alt: "Taktik i surfplattan: uppställning på planen och spelarnas roller i en tabell.", width: 2388, height: 1668, device: "ipad" },
  },
  {
    id: "scouting",
    title: "Scouting",
    body: "En scouttavla för spelare utanför truppen, från upptäckt till aktuell för värvning, med rapporter som hela ledarstaben kan läsa.",
    points: ["Bevaka spelare inför kommande säsonger.", "Varje rapport sammanfattas på en skärm."],
<<<<<<< HEAD
    picture: { name: "scouting", alt: "Scouting: spelare utanför truppen på en tavla, från upptäckt till aktuell för värvning.", width: 1920, height: 1200, device: "macbook" },
=======
    picture: { name: "scouting", alt: "Scouting: spelare utanför truppen på en tavla, från upptäckt till aktuell för värvning.", width: 1920, height: 1200, zoom: { x: 90, y: 330, w: 720, h: 420 } },
>>>>>>> origin/main
  },
  {
    id: "traning",
    title: "Träning och fys",
    body: "Fysansvarig och medicinsk personal delar en flik: närvaro på träning, fysiska värden och vem som är tillgänglig.",
    points: [
      "Medicinsk personal anger bara om spelaren är tillgänglig, aldrig varför.",
      "Träningsdagar per period, som klubben själv lägger upp.",
    ],
  },
  {
    id: "match",
    title: "Match",
    body: "Utvärdera matcherna mot spelidén och följ över tid hur laget klarar olika slags motståndare.",
    points: [
      "Liverapport om motståndaren med matchklocka och färdiga knappar, utan att skriva långa texter.",
      "Markera mönster och formationsbyten under matchens gång.",
    ],
  },
  {
    id: "sasong",
    title: "Säsongen",
    body: "Lägg upp försäsong, cup och seriestart. Innan säsongen börjar bekräftar de ledare klubben väljer vilka spelare som stannar.",
    points: [
      "Utvärdera säsongen och planera nästa: strategi, önskad trupp och värvningsmål.",
      "Varje ny säsong blir ett nytt kapitel, och de gamla finns kvar att läsa.",
    ],
  },
];

const START: string[] = [
  "Skapa ett konto",
  "Skapa klubben",
  "Välj vilka delar ni vill använda",
  "Lägg upp säsongen",
  "Beskriv spelidén",
  "Lägg in spelarna, för hand eller från en lista",
  "Bjud in ledarna",
];

const TOC = [{ id: "kom-igang", title: "Kom igång" }, ...SECTIONS, { id: "roller", title: "Roller och lag" }];

export default function HowItWorksPage() {
  return (
<<<<<<< HEAD
    <div className="relative flex flex-1 flex-col overflow-x-clip">
=======
    <div className="relative flex flex-1 flex-col">
>>>>>>> origin/main
      <AmbientBackground />
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 pb-20 sm:px-6">
        <div className="flex max-w-2xl flex-col gap-4 py-12 sm:py-16">
          <h1 className="text-4xl leading-tight font-bold sm:text-5xl">{t("how.title", "Från spelidé till trupp")}</h1>
          <p className="text-lg text-muted">
            {t(
              "how.lead",
              "Först hur ni vill spela, sedan vad spelarna kan, till sist hur det passar ihop.",
            )}
          </p>
        </div>

        <div className="grid gap-10 border-t border-border lg:grid-cols-[12rem_1fr] lg:gap-16">
          <nav aria-label={t("how.toc", "Innehåll")} className="hidden lg:block">
            <ul className="glass sticky top-4 mt-10 flex flex-col rounded-[1.25rem] px-2 py-3 text-sm">
              {TOC.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="flex min-h-11 items-center rounded-xl px-3 text-muted hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary-ink">
                    {t(`how.${s.id}.title`, s.title)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex min-w-0 flex-col">
            <section id="kom-igang" aria-labelledby="kom-igang-h" className="scroll-mt-4 py-10">
              <h2 id="kom-igang-h" className="text-2xl font-semibold">
                {t("how.kom-igang.title", "Kom igång")}
              </h2>
              <p className="mt-2 max-w-prose text-muted">
                {t(
                  "how.kom-igang.body",
                  "Den som skapar klubben går igenom några korta steg. Det mesta kan fyllas i senare.",
                )}
              </p>
              <ol className="mt-5 grid max-w-2xl sm:grid-cols-2 sm:gap-x-10">
                {START.map((step, i) => (
                  <li key={step} className="flex min-h-11 items-center gap-3 border-b border-border py-2">
                    <span className="num w-4 text-muted">{i + 1}</span>
                    {t(`how.start.${i}`, step)}
                  </li>
                ))}
              </ol>
            </section>

            {SECTIONS.map((s) => (
              <section
                key={s.id}
                id={s.id}
                aria-labelledby={`${s.id}-h`}
                className={`grid scroll-mt-4 gap-6 border-t border-border py-10 ${
                  s.picture?.device === "iphone" ? "xl:grid-cols-[1fr_15rem] xl:gap-12" : ""
                }`}
              >
                <div>
                  <h2 id={`${s.id}-h`} className="text-2xl font-semibold">
                    {t(`how.${s.id}.title`, s.title)}
                  </h2>
                  <p className="mt-2 max-w-prose text-muted">{t(`how.${s.id}.body`, s.body)}</p>
                  <ul className="mt-4 flex max-w-prose list-disc flex-col gap-1.5 pl-5 marker:text-muted">
                    {s.points.map((point, i) => (
                      <li key={point}>{t(`how.${s.id}.point.${i}`, point)}</li>
                    ))}
                  </ul>
                </div>
                {s.picture && (
                  <div className="min-w-0">
                    <DeviceShot
                      device={s.picture.device}
                      name={s.picture.name}
                      alt={s.picture.alt}
                      width={s.picture.width}
                      height={s.picture.height}
                      sizes={s.picture.device === "iphone" ? "15rem" : "(min-width: 1024px) 45rem, 150vw"}
                      className={
                        s.picture.device === "iphone"
                          ? "w-full max-w-[15rem]"
                          : s.picture.device === "ipad"
                            ? "device-bleed max-w-2xl"
                            : "device-bleed max-w-3xl"
                      }
                    />
                  </div>
                )}
              </section>
            ))}

            <section id="roller" aria-labelledby="roller-h" className="scroll-mt-4 border-t border-border py-10">
              <h2 id="roller-h" className="text-2xl font-semibold">
                {t("how.roller.title", "Roller och lag")}
              </h2>
              <p className="mt-2 max-w-prose text-muted">
                {t(
                  "how.roller.body",
                  "Varje person har en roll på sitt konto, till exempel tränare, sportchef, styrelse, scout, analytiker, fystränare eller medicinsk personal. Menyn följer rollen, och en admin bestämmer vem som ser vad. En förening kan ha flera lag och växla mellan dem.",
                )}
              </p>
              <p className="mt-3 max-w-prose text-muted">
                {t(
                  "how.roller.data",
                  "Klubbens uppgifter tillhör klubben. Den kan när som helst exportera allt eller radera klubben.",
                )}{" "}
                <Link href="/integritet" className="font-medium text-primary-ink underline">
                  {t("landing.data.link", "Läs om integritet")}
                </Link>
              </p>
            </section>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-10">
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
        </div>
      </main>
    </div>
  );
}
