import type { Metadata } from "next";
import Link from "next/link";
import { ArenaTour, type ArenaStop } from "@/components/landing/arena-tour";
import { SiteHeader } from "@/components/landing/site-header";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: `Arenan – ${APP_NAME}`,
  description: "Samma lag, olika platser: se vad styrelsen, sportchefen, analytikern, scouten och tränaren ser i appen.",
};

// A second, separate start page with a 3D arena (TJ, 2026-12-26): it sits
// beside /valkommen and does not change it. Public, like the start page.

const STOPS: ArenaStop[] = [
  {
    id: "styrelse",
    label: t("arena.board.label", "Styrelsen"),
    where: t("arena.board.where", "Läktaren, mitt på långsidan"),
    title: t("arena.board.title", "Styrelse och ägare"),
    lead: t("arena.board.lead", "Ser helheten: vart klubben är på väg och om truppen passar målen."),
    items: [
      [t("nav.menu.home", "Hem"), t("arena.board.1", "En kort summering av truppen och säsongen")],
      [t("nav.menu.season", "Säsong"), t("arena.board.2", "Utvärdering, önskad trupp och rekryteringsmål")],
      [t("nav.menu.playingIdea", "Identitet"), t("arena.board.3", "Styrelsens egna mål, synliga bara för styrelsen")],
    ],
  },
  {
    id: "sportchef",
    label: t("arena.director.label", "Sportchefen"),
    where: t("arena.director.where", "Uppe på läktaren, med överblick"),
    title: t("arena.director.title", "Sportchef"),
    lead: t("arena.director.lead", "Bygger truppen: vad laget behöver och vem som ska hitta det."),
    items: [
      [t("arena.director.1a", "Prioriteringar"), t("arena.director.1", "Ordningen på vad truppen behöver, synlig för scouterna")],
      [t("arena.director.2a", "Uppdrag"), t("arena.director.2", "Ge scouterna uppdrag, med vem och till när")],
      [t("arena.director.3a", "Rapporter"), t("arena.director.3", "Scoutrapporter och analyser som skickas till dig")],
    ],
  },
  {
    id: "analytiker",
    label: t("arena.analyst.label", "Analytikern"),
    where: t("arena.analyst.where", "Högt upp, vid kortsidan"),
    title: t("arena.analyst.title", "Analytiker"),
    lead: t("arena.analyst.lead", "Ser mönstren: hur laget spelar mot identiteten och mot olika motståndare."),
    items: [
      [t("nav.menu.match", "Match"), t("arena.analyst.1", "Utvärdering av spelet mot klubbens identitet")],
      [t("arena.analyst.2a", "Motståndare"), t("arena.analyst.2", "Live-rapport med matchklocka, faser och mönster")],
      [t("nav.menu.datahub", "Datahub"), t("arena.analyst.3", "Siffror över tid för varje spelare")],
    ],
  },
  {
    id: "scout",
    label: t("arena.scout.label", "Scouten"),
    where: t("arena.scout.where", "Bland publiken, på andra långsidan"),
    title: t("arena.scout.title", "Scout"),
    lead: t("arena.scout.lead", "Hittar spelarna: följer dem över tid och rapporterar hem."),
    items: [
      [t("arena.scout.1a", "Mina uppdrag"), t("arena.scout.1", "Vad du ska göra, för vem och till när")],
      [t("arena.scout.2a", "Scouting"), t("arena.scout.2", "Spelare vi följer, med den senaste rapporten")],
      [t("arena.scout.3a", "Skicka internt"), t("arena.scout.3", "Rapporter till sportchefen, tränaren eller styrelsen")],
    ],
  },
  {
    id: "tranare",
    label: t("arena.coach.label", "Tränaren"),
    where: t("arena.coach.where", "Vid planen, på långsidan"),
    title: t("arena.coach.title", "Huvudtränare"),
    lead: t("arena.coach.lead", "Förbereder nästa match: vem som är borta, vad motståndaren gör och hur laget ställs upp."),
    items: [
      [t("nav.menu.home", "Hem"), t("arena.coach.1", "Vilka som är borta och nyckelorden om nästa motståndare")],
      [t("arena.coach.2a", "Taktik"), t("arena.coach.2", "Taktiktavla med startelvan")],
      [t("nav.menu.squad", "Trupp"), t("arena.coach.3", "Lagbild och bedömning av varje spelare")],
    ],
  },
];

export default function ArenaPage() {
  return (
    <main className="relative flex flex-1 flex-col overflow-x-clip">
      <section aria-labelledby="arena-heading" className="relative h-[100svh] min-h-[560px] w-full">
        <ArenaTour
          stops={STOPS}
          overviewLabel={t("arena.overview", "Översikt")}
          fallbackText={t("arena.noGl", "Din webbläsare kan inte visa 3D. Välj en plats nedan för att se vad varje roll ser i appen.")}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-background via-background/70 to-transparent pb-16">
          <div className="pointer-events-auto">
            <SiteHeader back />
          </div>
          <div className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 sm:pt-6">
            <h1 id="arena-heading" className="text-2xl leading-[1.1] font-bold sm:text-4xl">
              {t("arena.title", "Samma lag. Olika platser.")}
            </h1>
            <p className="mt-2 max-w-md text-muted max-sm:hidden">
              {t(
                "arena.body",
                "På matchdagen sitter alla på olika ställen. I appen ser de samma trupp, var och en med det som hör till deras roll.",
              )}
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-6xl flex-col items-start gap-4 px-4 py-16 sm:px-6 sm:py-20">
        <h2 className="text-2xl font-semibold sm:text-3xl">{t("arena.more.title", "Vill du veta mer?")}</h2>
        <p className="max-w-xl text-muted">
          {t("arena.more.body", "Läs hur varje del fungerar, eller hör av dig så visar vi appen för din klubb.")}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/sa-fungerar-det" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink">
            {t("landing.nav.how", "Så fungerar det")}
          </Link>
          <Link href="/#kontakt" className="glass inline-flex min-h-11 items-center rounded-lg px-5 font-semibold hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink">
            {t("landing.nav.contact", "Kontakta oss")}
          </Link>
        </div>
      </section>
    </main>
  );
}
