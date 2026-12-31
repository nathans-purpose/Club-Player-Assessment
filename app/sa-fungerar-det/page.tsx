import type { Metadata } from "next";
import Link from "next/link";
import { AmbientBackground } from "@/components/ambient-background";
import { SiteHeader } from "@/components/landing/site-header";
import { DeviceMockup } from "@/components/landing/device-mockup";
import { Shot } from "@/components/landing/shot";
import { ChapterNav } from "@/components/landing/chapter-nav";
import { ContactBox } from "@/components/landing/contact-box";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: `Så fungerar det – ${APP_NAME}`,
  description:
    "En säsong i Regia: försäsong, matchveckan, kontoret och säsongens slut.",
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
    laptop: {
      name: "sasong-forsasong",
      alt: "Identitet: klubbens linje, truppen, fysisk profil, spelet på planen och kravprofil per position.",
    },
    phone: {
      name: "sasong-forsasong-mobil",
      alt: "Truppen i telefonen: spelarkort med position, matcher och träningar.",
    },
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
    laptop: {
      name: "sasong-matchveckan",
      alt: "Taktik: uppställning på planen och spelarnas roller, rollförmåga och status i en tabell.",
    },
    phone: {
      name: "sasong-matchveckan-mobil",
      alt: "Motståndarrapport i telefonen: scoutens sammanfattning och matchens skeden.",
    },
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
    laptop: {
      name: "sasong-kontoret",
      alt: "Ekonomi: kassan över året, budget, prognos, sponsorer och senaste poster.",
    },
    phone: {
      name: "sasong-kontoret-mobil",
      alt: "Styrelsens möten i telefonen: kommande och tidigare möten med protokoll.",
    },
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
    laptop: {
      name: "sasong-slut",
      alt: "Scouting: spelare utanför truppen på en tavla, från upptäckt till aktuell för värvning.",
    },
    phone: {
      name: "sasong-slut-mobil",
      alt: "Önskelistan i telefonen: spelare per position med scoutens rapport.",
    },
  },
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
  const nav = CHAPTERS.map((c) => ({
    id: c.id,
    title: t(`how.${c.id}.title`, c.title),
    short: t(`how.${c.id}.short`, c.short),
  }));
  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip">
      <AmbientBackground />
      <SiteHeader back plain />

      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 pb-20 sm:px-6">
        <h1 className="hero-fade pt-10 pb-8 text-center text-4xl leading-tight font-bold tracking-tight sm:pt-16 sm:pb-10 sm:text-6xl">
          {t("how.season.title", "En säsong i Regia")}
        </h1>

        <ChapterNav
          chapters={nav}
          label={t("how.chapters", "Kapitel")}
          endId="kom-igang"
        />

        {CHAPTERS.map((c, i) => (
          <section
            key={c.id}
            id={c.id}
            aria-labelledby={`${c.id}-h`}
            className={`grid min-h-[100svh] scroll-mt-24 content-center items-center gap-8 py-16 lg:gap-14 ${
              i % 2 === 1
                ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]"
                : "lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
            }`}
          >
            <div className={`chapter-fade ${i % 2 === 1 ? "lg:order-2" : ""}`}>
              <div className="chapter-text">
                <p className="text-xs font-semibold tracking-[0.08em] text-primary-ink uppercase">
                  {t("how.chapter", "Kapitel {n}").replace(
                    "{n}",
                    String(i + 1),
                  )}
                </p>
                <h2
                  id={`${c.id}-h`}
                  className="mt-2 text-3xl font-semibold tracking-tight"
                >
                  {t(`how.${c.id}.title`, c.title)}
                </h2>
                <ul className="mt-5 flex flex-col gap-2.5">
                  {c.points.map((point, k) => (
                    <li key={point} className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-2.5 h-1.5 w-1.5 flex-none rounded-full bg-primary-ink"
                      />
                      {t(`how.${c.id}.point.${k}`, point)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div
              className={`chapter-fade min-w-0 ${i % 2 === 1 ? "lg:order-1" : ""}`}
            >
              <div className="chapter-devices">
                <Devices chapter={c} />
              </div>
            </div>
          </section>
        ))}

        {/* Clubs come in by invitation for now (TJ, 2026-12-31): the contact box ends the page. */}
        <section
          id="kom-igang"
          aria-labelledby="kom-igang-h"
          className="grid scroll-mt-24 content-center py-24 gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:gap-14"
        >
          <div className="chapter-in">
            <h2
              id="kom-igang-h"
              className="text-3xl font-semibold tracking-tight"
            >
              {t("how.kom-igang.title", "Kom igång")}
            </h2>
            <p className="mt-4 text-muted">
              {t(
                "how.kom-igang.invite",
                "Regia är inte öppet för alla ännu. Just nu kommer föreningar in via inbjudan. Berätta om er, så hör vi av oss.",
              )}
            </p>
          </div>
          <div className="chapter-in">
            <ContactBox />
          </div>
        </section>

        <p className="pt-6 text-[0.5rem] leading-snug text-muted">
          {t(
            "how.data.tiny",
            "Klubbens uppgifter tillhör klubben, som när som helst kan exportera allt eller radera klubben.",
          )}{" "}
          <Link href="/integritet" className="underline">
            {t("landing.data.link", "Läs om integritet")}
          </Link>
        </p>
      </main>
    </div>
  );
}
