import type { Metadata } from "next";
import Link from "next/link";
import { AmbientBackground } from "@/components/ambient-background";
import { SiteHeader } from "@/components/landing/site-header";
import { DeviceMockup } from "@/components/landing/device-mockup";
import { Shot } from "@/components/landing/shot";
import { ChapterNav } from "@/components/landing/chapter-nav";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: `Så fungerar det – ${APP_NAME}`,
  description: "En säsong i Regia: försäsong, matchveckan, kontoret och säsongens slut.",
};

// The deeper page behind the start page, told as one season in four chapters
// (TJ, 2026-12-31), so the board's and the office's parts are in it as well as
// the coach's. Every line only claims what the app does today.
//
// Pictures: public/startsida/sasong-<chapter>[-mobil][-morkt].webp, taken from
// a local, made-up demo club (Norrvikens IF). Desktop 1440 × 900 at 4/3,
// phone 390 × 797 (the screen below the status bar) at 2.

type Chapter = {
  id: string;
  title: string;
  short: string;
  points: string[];
  laptop: { name: string; alt: string };
  phone: { name: string; alt: string };
};

const CHAPTERS: Chapter[] = [
  {
    id: "forsasong",
    title: "Försäsong",
    short: "Försäsong",
    points: [
      "Identiteten: hur ni vill spela, för laget och för varje position",
      "Varje roll fyller i sin del, styrelsen klubbens linje och mål",
      "Spelarna läggs in från bild, PDF eller Excel",
      "Ledarna bedömer spelarna var för sig, per position eller med egen lista",
      "Truppen fastställs inför seriestart",
    ],
    laptop: { name: "sasong-forsasong", alt: "Identitet: klubbens linje, truppen, fysisk profil, spelet på planen och kravprofil per position." },
    phone: { name: "sasong-forsasong-mobil", alt: "Truppen i telefonen: spelarkort med position, matcher och träningar." },
  },
  {
    id: "matchveckan",
    title: "Matchveckan",
    short: "Match",
    points: [
      "Hem visar nästa motståndare och vem som är borta",
      "Träningsplan med övningar, närvaro och fystester",
      "Skador och frånvaro, där bara medicinskt ansvarig ser orsaken",
      "Laguppställning och taktiktavla utifrån identiteten",
      "Liverapport om motståndaren med matchklocka, och utvärdering efter matchen",
    ],
    laptop: { name: "sasong-matchveckan", alt: "Taktik: uppställning på planen och spelarnas roller, rollförmåga och status i en tabell." },
    phone: { name: "sasong-matchveckan-mobil", alt: "Motståndarrapport i telefonen: scoutens sammanfattning och matchens skeden." },
  },
  {
    id: "kontoret",
    title: "Kontoret",
    short: "Kontor",
    points: [
      "Styrelsens möten med dagordning, beslut och protokoll som PDF",
      "Årshjul och året i korthet",
      "Budget, poster med kvitton, kassa, sponsorer och prognos",
      "Personal och organisationsschema",
      "Marknadsföring: inlägg, kommentarer och statistik",
    ],
    laptop: { name: "sasong-kontoret", alt: "Ekonomi: kassan över året, budget, prognos, sponsorer och senaste poster." },
    phone: { name: "sasong-kontoret-mobil", alt: "Styrelsens möten i telefonen: kommande och tidigare möten med protokoll." },
  },
  {
    id: "slut",
    title: "Säsongens slut",
    short: "Slut",
    points: [
      "Ledarna utvärderar säsongen, var för sig",
      "Planera nästa: strategi, önskad trupp och värvningsmål",
      "Sportchefen ger rekryteringsteamet uppdrag, rapporterna samlas på en tavla",
      "Önskelista och kommande säsonger",
      "Nästa säsong blir ett nytt kapitel, och de gamla finns kvar att läsa",
    ],
    laptop: { name: "sasong-slut", alt: "Scouting: spelare utanför truppen på en tavla, från upptäckt till aktuell för värvning." },
    phone: { name: "sasong-slut-mobil", alt: "Önskelistan i telefonen: spelare per position med scoutens rapport." },
  },
];

const ALL_YEAR = ["Hem för varje roll", "Kalender", "Meddelanden", "Notiser", "Tabell"];

const START: string[] = [
  "Föreningen läggs upp och admin bjuds in",
  "Välj vilka delar ni vill använda",
  "Lägg upp säsongen",
  "Beskriv identiteten",
  "Lägg in spelarna",
  "Bjud in ledarna",
];

/** The computer with the phone in front of it, lower right, as on the start page. */
function Devices({ chapter }: { chapter: Chapter }) {
  return (
    <div className="relative mx-auto aspect-[1/0.62] w-full max-w-3xl">
      <div className="absolute top-0 left-0 w-[80%]">
        <DeviceMockup device="macbook">
          <Shot
            name={chapter.laptop.name}
            alt={t(`how.${chapter.id}.laptop`, chapter.laptop.alt)}
            width={1920}
            height={1200}
            sizes="(min-width: 1024px) 40rem, 80vw"
            className="h-full w-full object-cover object-left-top"
          />
        </DeviceMockup>
      </div>
      <div className="absolute right-0 bottom-0 w-[22%]">
        <DeviceMockup device="iphone">
          <Shot
            name={chapter.phone.name}
            alt={t(`how.${chapter.id}.phone`, chapter.phone.alt)}
            width={780}
            height={1594}
            sizes="(min-width: 1024px) 12rem, 25vw"
            className="h-full w-full object-cover object-top"
          />
        </DeviceMockup>
      </div>
    </div>
  );
}

export default function HowItWorksPage() {
  const nav = CHAPTERS.map((c) => ({ id: c.id, title: t(`how.${c.id}.title`, c.title), short: t(`how.${c.id}.short`, c.short) }));
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      <AmbientBackground />
      <SiteHeader back plain />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 pb-20 sm:px-6">
        <h1 className="pt-10 pb-8 text-center text-4xl leading-tight font-bold tracking-tight sm:pt-16 sm:pb-10 sm:text-6xl">
          {t("how.season.title", "En säsong i Regia")}
        </h1>

        <ChapterNav chapters={nav} label={t("how.chapters", "Kapitel")} />

        {CHAPTERS.map((c, i) => (
          <section
            key={c.id}
            id={c.id}
            aria-labelledby={`${c.id}-h`}
            className={`grid scroll-mt-36 items-center gap-8 py-14 sm:py-20 lg:gap-14 ${
              i % 2 === 1 ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]" : "lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
            }`}
          >
            <div className={i % 2 === 1 ? "lg:order-2" : undefined}>
              <p className="text-xs font-semibold tracking-[0.08em] text-primary-ink uppercase">
                {t("how.chapter", "Kapitel {n}").replace("{n}", String(i + 1))}
              </p>
              <h2 id={`${c.id}-h`} className="mt-2 text-3xl font-semibold tracking-tight">
                {t(`how.${c.id}.title`, c.title)}
              </h2>
              <ul className="mt-5 flex flex-col gap-2.5">
                {c.points.map((point, k) => (
                  <li key={point} className="flex gap-3">
                    <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 flex-none rounded-full bg-primary-ink" />
                    {t(`how.${c.id}.point.${k}`, point)}
                  </li>
                ))}
              </ul>
            </div>
            <div className={`min-w-0 ${i % 2 === 1 ? "lg:order-1" : ""}`}>
              <Devices chapter={c} />
            </div>
          </section>
        ))}

        <section aria-labelledby="hela-aret-h" className="border-t border-border py-12 sm:py-14">
          <h2 id="hela-aret-h" className="text-2xl font-semibold">
            {t("how.allYear.title", "Hela året")}
          </h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {ALL_YEAR.map((item, k) => (
              <li key={item} className="glass flex min-h-11 items-center rounded-xl px-4 font-medium">
                {t(`how.allYear.${k}`, item)}
              </li>
            ))}
          </ul>
        </section>

        <section id="kom-igang" aria-labelledby="kom-igang-h" className="scroll-mt-20 border-t border-border py-12 sm:py-14">
          <h2 id="kom-igang-h" className="text-2xl font-semibold">
            {t("how.kom-igang.title", "Kom igång")}
          </h2>
          <ol className="mt-5 grid max-w-3xl sm:grid-cols-2 sm:gap-x-10">
            {START.map((step, i) => (
              <li key={step} className="flex min-h-11 items-center gap-3 border-b border-border py-2">
                <span className="num w-4 text-muted">{i + 1}</span>
                {t(`how.start2.${i}`, step)}
              </li>
            ))}
          </ol>
        </section>

        <section id="roller" aria-labelledby="roller-h" className="scroll-mt-20 border-t border-border py-12 sm:py-14">
          <h2 id="roller-h" className="text-2xl font-semibold">
            {t("how.roller.title", "Roller och lag")}
          </h2>
          <p className="mt-3 max-w-prose text-muted">
            {t(
              "how.roller.body2",
              "Varje person har en eller flera roller, och menyn och Hem följer dem. Var och en kan ordna sin egen meny och sitt eget Hem. En förening kan ha flera lag och växla mellan dem.",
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
            href="/#kontakt"
            className="inline-flex min-h-12 items-center rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
          >
            {t("landing.nav.contact", "Kontakta oss")}
          </Link>
          <Link
            href="/logga-in"
            className="inline-flex min-h-12 items-center font-semibold text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-primary-ink"
          >
            {t("landing.nav.login", "Logga in")}
          </Link>
        </div>
      </main>
    </div>
  );
}
