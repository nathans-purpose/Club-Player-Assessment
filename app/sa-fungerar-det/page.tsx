import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/landing/site-header";
import { MenuIcon } from "@/components/menu-icon";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import type { MenuItem } from "@/lib/navigation/menu";

export const metadata: Metadata = {
  title: `Så fungerar det – ${APP_NAME}`,
  description: "Från spelidé till trupp: hur klubben kommer igång och vad varje del av appen gör.",
};

// The deeper page behind the start page: one short section per part of the app.

type Section = { id: string; icon: MenuItem; title: string; body: string; points: string[] };

const SECTIONS: Section[] = [
  {
    id: "spelide",
    icon: "playingIdea",
    title: "Spelidén",
    body: "Allt börjar med hur klubben vill spela. Beskriv spelidén steg för steg eller med egen text, för laget i stort och för varje position.",
    points: [
      "En kravprofil per position: de egenskaper som betyder mest just där.",
      "Sportchef, styrelse och tränare kan lägga till sina mål för truppen.",
      "Varje del kan visas för alla eller bara för samma nivå, till exempel styrelsen.",
    ],
  },
  {
    id: "bedomning",
    icon: "squad",
    title: "Bedömningen",
    body: "Varje ledare bedömer spelarna på egen hand, på en skala från 1 till 10. Med en kravprofil frågar spelarkortet efter positionens egna egenskaper.",
    points: [
      "Ange var spelaren passar: naturlig, funkar bra eller kan spela.",
      "Hoppa över en spelare du inte har sett tillräckligt.",
      "Omdömena läggs ihop, så ingen enskild röst avgör.",
    ],
  },
  {
    id: "trupp",
    icon: "datahub",
    title: "Truppen och datan",
    body: "Lagbilden visar hela truppen på planen, färgad efter bedömningen. Datahub samlar siffrorna om alla spelare på ett ställe.",
    points: [
      "Se var det finns gott om alternativ och var de saknas.",
      "Filtrera och sök bland spelarna.",
      "Ålder och, för klubbar som har det, kontraktens slut.",
    ],
  },
  {
    id: "taktik",
    icon: "tactics",
    title: "Taktik",
    body: "En taktiktavla där ni flyttar spelarna, väljer uppställning och bestämmer hur laget ska spela.",
    points: ["Planen till vänster, spelarna i en tabell bredvid."],
  },
  {
    id: "scouting",
    icon: "scouting",
    title: "Scouting",
    body: "En scouttavla för spelare utanför truppen, från upptäckt till aktuell för värvning, med rapporter som hela ledarstaben kan läsa.",
    points: ["Bevaka spelare inför kommande säsonger.", "Rapporten sammanfattas på en skärm."],
  },
  {
    id: "traning",
    icon: "training",
    title: "Träning och fys",
    body: "Fysansvarig och medicinsk personal delar en flik: närvaro på träning, fysiska värden och vem som är tillgänglig.",
    points: [
      "Medicinsk personal anger bara om spelaren är tillgänglig, aldrig varför.",
      "Träningsdagar per period, som klubben själv lägger upp.",
    ],
  },
  {
    id: "match",
    icon: "match",
    title: "Match",
    body: "Utvärdera matcherna mot spelidén och följ över tid hur laget klarar olika slags motståndare.",
    points: [
      "Liverapport om motståndaren med matchklocka och färdiga knappar, utan att skriva långa texter.",
      "Markera mönster och formationsbyten under matchens gång.",
    ],
  },
  {
    id: "sasong",
    icon: "season",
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

export default function HowItWorksPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-col gap-14 px-4 pb-20 pt-6 sm:px-6 sm:pt-12">
        <div className="flex max-w-2xl flex-col gap-4">
          <Link href="/" className="inline-flex min-h-11 items-center self-start text-sm font-medium text-primary-ink">
            <span aria-hidden="true">←&nbsp;</span>
            {t("how.back", "Till startsidan")}
          </Link>
          <h1 className="text-[2rem] leading-tight font-bold sm:text-[2.75rem]">
            {t("how.title", "Från spelidé till trupp")}
          </h1>
          <p className="text-lg text-muted">
            {t(
              "how.lead",
              "Så här hänger delarna ihop. Klubben väljer själv vilka den använder, och varje person ser det som rör deras roll.",
            )}
          </p>
        </div>

        <div className="grid gap-10 lg:grid-cols-[14rem_1fr]">
          <nav aria-label={t("how.toc", "Innehåll")} className="hidden lg:block">
            <ul className="sticky top-6 flex flex-col gap-0.5 text-sm">
              {[{ id: "kom-igang", title: "Kom igång" }, ...SECTIONS, { id: "roller", title: "Roller och lag" }].map(
                (s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="flex min-h-11 items-center rounded-lg px-3 text-muted hover:bg-surface-muted hover:text-foreground"
                    >
                      {t(`how.${s.id}.title`, s.title)}
                    </a>
                  </li>
                ),
              )}
            </ul>
          </nav>

          <div className="flex min-w-0 flex-col gap-4">
            <section id="kom-igang" aria-labelledby="kom-igang-h" className="card card-glow scroll-mt-6 p-6 sm:p-8">
              <h2 id="kom-igang-h" className="text-xl font-semibold">
                {t("how.kom-igang.title", "Kom igång")}
              </h2>
              <p className="mt-2 text-muted">
                {t(
                  "how.kom-igang.body",
                  "Den som skapar klubben går igenom några korta steg. Det mesta kan fyllas i senare.",
                )}
              </p>
              <ol className="mt-5 grid gap-2 sm:grid-cols-2">
                {START.map((step, i) => (
                  <li key={step} className="card-inset flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
                    <span className="num w-5 text-primary-ink">{i + 1}</span>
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
                className="card grid scroll-mt-6 gap-4 p-6 sm:grid-cols-[2.5rem_1fr] sm:p-8"
              >
                <span className="icon-tile">
                  <MenuIcon item={s.icon} className="h-6 w-6" />
                </span>
                <div>
                  <h2 id={`${s.id}-h`} className="text-xl font-semibold">
                    {t(`how.${s.id}.title`, s.title)}
                  </h2>
                  <p className="mt-2 max-w-prose text-muted">{t(`how.${s.id}.body`, s.body)}</p>
                  <ul className="mt-4 flex flex-col gap-2">
                    {s.points.map((point, i) => (
                      <li key={point} className="flex gap-2.5 text-sm">
                        <span aria-hidden="true" className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        {t(`how.${s.id}.point.${i}`, point)}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            ))}

            <section id="roller" aria-labelledby="roller-h" className="card card-glow scroll-mt-6 p-6 sm:p-8">
              <h2 id="roller-h" className="text-xl font-semibold">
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
                <Link href="/integritet" className="font-medium text-primary-ink">
                  {t("landing.data.link", "Läs om integritet")}
                </Link>
              </p>
            </section>

            <div className="flex flex-wrap items-center gap-2 pt-4">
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
          </div>
        </div>
      </main>
    </div>
  );
}
