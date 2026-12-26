import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EditableText } from "@/components/text-edit";
import { InfoTip } from "@/components/info-tip";
import { requireClubAdmin } from "@/lib/assessment/data";
import { APP_NAME } from "@/lib/config";
import { t, te } from "@/lib/i18n";
import { loadFogisLink, loadTables } from "@/lib/table/data";
import { fetchClub, FogisError } from "@/lib/table/fogis";
import type { FogisTeam } from "@/lib/table/model";
import { KeyForm, ShownSwitch, ShownTablesForm, TeamForm } from "./forms";

export const metadata: Metadata = { title: `Tabell – Inställningar – ${APP_NAME}` };

/** Svenska Fotbollförbundet's API portal, where a club applies for its key. */
const PORTAL = "https://api-fogis-association.developer.azure-api.net/";

// Inställningar › Tabell: the optional link to Svenska Fotbollförbundet. The
// club applies for a free key itself, pastes it here, and the app fetches the
// team's league and cup tables. Tabell is only in the menu while it is on.
export default function TableSettingsPage({ params }: PageProps<"/klubb/[clubId]/installningar/tabell">) {
  return (
    <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
      <TableSettings params={params} />
    </Suspense>
  );
}

async function TableSettings({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/tabell">, "params">) {
  const { clubId } = await params;
  const context = await requireClubAdmin(clubId);
  const { supabase, club, team, season } = context;
  const on = club.features.includes("table");
  const link = await loadFogisLink(supabase, clubId);

  // With a key, the federation's teams of the club, to pick this team from.
  let fogisTeams: FogisTeam[] = [];
  let fetchError: string | null = null;
  if (link?.keyHint) {
    const { data: key } = await supabase.rpc("fogis_key", { p_club_id: clubId });
    if (typeof key === "string" && key) {
      try {
        fogisTeams = (await fetchClub(key)).teams;
      } catch (e) {
        fetchError = e instanceof FogisError ? e.message : t("table.settings.fetchError", "Det gick inte att nå förbundet just nu.");
      }
    }
  }
  const { data: teamRow } = team ? await supabase.from("teams").select("fogis_team_id").eq("id", team.id).maybeSingle() : { data: null };
  const tables = team && season ? await loadTables(supabase, team.id, season.id, { all: true }) : [];

  const box = "card flex flex-col gap-3 p-5";
  return (
    <>
      <div>
        <Link href={`/klubb/${clubId}/installningar`} className="inline-flex min-h-11 items-center text-sm underline">
          {t("settings.back", "← Inställningar")}
        </Link>
        <p className="text-sm text-muted">{[club.name, team?.name].filter(Boolean).join(" · ")}</p>
        <div className="mt-1 flex items-center gap-2">
          <EditableText as="h1" className="text-2xl font-bold" {...te("table.settings.title", "Tabell")} />
          <InfoTip label={t("common.aboutPage", "Om sidan")}>
            <EditableText
              as="p"
              {...te(
                "table.settings.intro",
                "Frivilligt. Med en nyckel från Svenska Fotbollförbundet hämtas lagets serie- och cuptabeller automatiskt. Tabell syns i menyn och på Hem för alla i klubben, även styrelsen, så länge den är påslagen.",
              )}
            />
          </InfoTip>
        </div>
      </div>

      <section className={box}>
        <ShownSwitch
          clubId={clubId}
          on={on}
          label={t("table.settings.show", "Visa Tabell i menyn och på Hem")}
          hint={t("table.settings.showHint", "Stäng av när som helst. Nyckeln och tabellerna finns kvar.")}
        />
      </section>

      <section className={box} aria-labelledby="key-heading">
        <div className="flex items-center gap-2">
          <h2 id="key-heading" className="font-semibold">
            {t("table.settings.keyTitle", "1. Föreningens nyckel")}
          </h2>
          <InfoTip label={t("common.explain", "Förklaring")}>
            {t(
              "table.settings.keyBody",
              "Nyckeln är gratis för föreningar i Svenska Fotbollförbundet. Den som företräder föreningen ansöker, och förbundet godkänner ansökan för hand inom några dagar.",
            )}
          </InfoTip>
        </div>
        <ol className="grid gap-2 text-sm sm:grid-cols-3">
          <li className="rounded-xl bg-surface-muted p-3">
            <span className="block text-xs font-semibold text-primary-ink">{t("table.settings.step1", "Steg 1")}</span>
            {t("table.settings.step1Body", "Registrera dig i förbundets ")}
            <a href={PORTAL} target="_blank" rel="noopener noreferrer" className="underline">
              {t("table.settings.portal", "API-portal")}
            </a>
          </li>
          <li className="rounded-xl bg-surface-muted p-3">
            <span className="block text-xs font-semibold text-primary-ink">{t("table.settings.step2", "Steg 2")}</span>
            {t("table.settings.step2Body", "Products › Club data › Subscribe. Välj distrikt och förening.")}
          </li>
          <li className="rounded-xl bg-surface-muted p-3">
            <span className="block text-xs font-semibold text-primary-ink">{t("table.settings.step3", "Steg 3")}</span>
            {t("table.settings.step3Body", "När ansökan är godkänd: kopiera nyckeln under Profile och klistra in den här.")}
          </li>
        </ol>
        <KeyForm
          clubId={clubId}
          hint={link?.keyHint ?? null}
          copy={{
            label: t("table.settings.keyLabel", "API-nyckel"),
            placeholder: t("table.settings.keyPlaceholder", "Klistra in nyckeln"),
            test: t("table.settings.test", "Spara och testa"),
            testing: t("table.settings.testing", "Testar …"),
            saved: link?.fogisClubName
              ? t("table.settings.savedFor", "En nyckel slutande på {hint} är sparad. Den hör till {club}.").replace("{club}", link.fogisClubName)
              : t("table.settings.saved", "En nyckel slutande på {hint} är sparad."),
            remove: t("table.settings.remove", "Ta bort nyckeln"),
            note: t(
              "table.settings.keyNote",
              "Nyckeln sparas krypterad och visas aldrig igen. Bara lag, matcher och tabeller hämtas, aldrig spelare eller andra personuppgifter.",
            ),
          }}
        />
        {link?.syncError && <p className="text-sm text-danger">{link.syncError}</p>}
      </section>

      {team && (
        <section className={box} aria-labelledby="team-heading">
          <h2 id="team-heading" className="font-semibold">
            {t("table.settings.teamTitle", "2. Vilket lag hos förbundet är {team}?").replace("{team}", team.name)}
          </h2>
          {!link?.keyHint ? (
            <p className="text-sm text-muted">{t("table.settings.teamNeedsKey", "Lägg in nyckeln först, så visas föreningens lag här.")}</p>
          ) : fetchError ? (
            <p className="text-sm text-danger">{fetchError}</p>
          ) : (
            <TeamForm
              clubId={clubId}
              teamId={team.id}
              teamName={team.name}
              current={teamRow?.fogis_team_id ?? null}
              options={fogisTeams.map((x) => ({ id: x.id, name: [x.name, x.ageCategory].filter(Boolean).join(" · ") }))}
              copy={{
                label: t("table.settings.teamLabel", "Laget hos förbundet"),
                none: t("table.settings.teamNone", "Inget valt"),
                save: t("table.settings.teamSave", "Spara och hämta"),
                saving: t("table.settings.teamSaving", "Hämtar …"),
              }}
            />
          )}
        </section>
      )}

      {tables.length > 0 && (
        <section className={box} aria-labelledby="shown-heading">
          <div className="flex items-center gap-2">
            <h2 id="shown-heading" className="font-semibold">
              {t("table.settings.shownTitle", "3. Vad som visas för {season}").replace("{season}", season?.label ?? "")}
            </h2>
            <InfoTip label={t("common.explain", "Förklaring")}>
              {t("table.settings.shownBody", "En tabell fyller hela sidan. Väljer ni två visas de sida vid sida.")}
            </InfoTip>
          </div>
          <ShownTablesForm
            clubId={clubId}
            tables={tables.map((x) => ({
              id: x.id,
              name: x.name,
              shown: x.shown,
              detail: [
                x.kind === "cup" ? t("table.kind.cup", "Cup") : t("table.kind.league", "Serie"),
                x.source === "fogis" ? t("table.settings.fromFogis", "från förbundet") : t("table.settings.byHand", "inlagd för hand"),
              ].join(" · "),
            }))}
            copy={{ save: t("common.save", "Spara"), saving: t("common.saving", "Sparar …") }}
          />
        </section>
      )}
    </>
  );
}
