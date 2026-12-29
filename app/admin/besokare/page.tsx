import { requireSuperadmin } from "@/lib/platform/admin";
import { referrerLabel, sitePageLabel } from "@/lib/usage/paths";
import { PERIODS, lastDays, periodOf } from "../period";
import { Bar, Choices, PageHead, Spark, Tile, minutes, num, pct } from "../ui";

type SiteStats = {
  visitors: number;
  visitors_before: number;
  views: number;
  median_ms: number | null;
  bounce: number | null;
  per_day: { day: string; n: number }[];
  per_hour: { hour: number; n: number }[];
  referrers: { host: string; n: number }[];
  pages: { path: string; n: number }[];
  devices: Record<string, number>;
  countries: { country: string; n: number }[];
  contact_open: number;
  contact_sent: number;
  first_day: string | null;
};

const COUNTRY = new Intl.DisplayNames(["sv"], { type: "region" });

/** The public website's visitors (superadmin), counted without cookies. */
export default async function VisitorsPage({ searchParams }: PageProps<"/admin/besokare">) {
  const { supabase } = await requireSuperadmin("/admin/besokare");
  const { period } = (await searchParams) as { period?: string };
  const p = periodOf(period);
  const { data } = await supabase.rpc("site_stats", { p_since: p.since.toISOString() });
  const s = (data ?? null) as SiteStats | null;
  const visitors = Number(s?.visitors ?? 0);
  const before = Number(s?.visitors_before ?? 0);
  const change = before ? (visitors - before) / before : null;
  const deviceTotal = Object.values(s?.devices ?? {}).reduce((a, b) => a + Number(b), 0) || 1;
  const refTotal = (s?.referrers ?? []).reduce((a, r) => a + Number(r.n), 0) || 1;
  const countryTotal = (s?.countries ?? []).reduce((a, r) => a + Number(r.n), 0) || 1;
  const peak = [...(s?.per_hour ?? [])].sort((a, b) => Number(b.n) - Number(a.n))[0];
  const days = lastDays(Math.max(2, Math.min(p.n, 90))).map((key) => Number(s?.per_day.find((d) => d.day === key)?.n ?? 0));
  const funnel = [
    ["Besökte hemsidan", visitors],
    ["Började skriva i Kontakta oss", Number(s?.contact_open ?? 0)],
    ["Skickade en förfrågan", Number(s?.contact_sent ?? 0)],
  ] as const;

  return (
    <>
      <PageHead
        title="Besökare"
        info="Besökare på den öppna hemsidan (startsidan, Så fungerar det, Logga in, Integritet, Villkor). Regia räknar själv utan kakor: en besökare känns igen under ett dygn med en kod som byts varje dag, så samma person räknas en gång per dag. Tid på sidan är ungefärlig. Inloggade räknas under Användning i stället. Siffrorna börjar när mätningen slogs på."
      >
        <Choices items={PERIODS.map(([d, label]) => ({ href: `/admin/besokare?period=${d}`, label, on: d === p.days }))} />
      </PageHead>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile title="Besökare">
          <div className="num text-4xl leading-none">{num(visitors)}</div>
          <p className="text-sm text-muted">
            {change === null ? "ingen period att jämföra med än" : `${change >= 0 ? "+" : ""}${pct(change)} mot perioden före`}
          </p>
        </Tile>
        <Tile title="Sidvisningar">
          <div className="num text-4xl leading-none">{num(Number(s?.views ?? 0))}</div>
          <p className="text-sm text-muted">
            {visitors ? `${(Number(s?.views ?? 0) / visitors).toLocaleString("sv-SE", { maximumFractionDigits: 1 })} per besök` : "–"}
          </p>
        </Tile>
        <Tile title="Tid på sidan">
          <div className="num text-4xl leading-none">{minutes(s?.median_ms)}</div>
          <p className="text-sm text-muted">mittvärde per besök, ungefärlig</p>
        </Tile>
        <Tile title="Lämnar direkt">
          <div className="num text-4xl leading-none">{s?.bounce == null ? "–" : pct(Number(s.bounce))}</div>
          <p className="text-sm text-muted">tittar bara på en sida</p>
        </Tile>
      </div>
      <div className="grid gap-4 xl:grid-cols-4">
        <Tile title="Besökare per dag" className="xl:col-span-3">
          <Spark values={days} className="h-44" />
        </Tile>
        <Tile title="Från besök till förfrågan">
          {funnel.map(([label, n]) => (
            <div key={label} className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-3 text-sm">
                <span>{label}</span>
                <span className="num">{num(n)}</span>
              </div>
              <Bar value={visitors ? (n / visitors) * 100 : 0} className="h-2.5" />
            </div>
          ))}
          <p className="mt-auto text-sm text-muted">
            {visitors ? `${pct(Number(s?.contact_sent ?? 0) / visitors)} av besökarna skickar en förfrågan` : ""}
          </p>
        </Tile>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile title="Varifrån">
          {(s?.referrers ?? []).length ? (
            (s?.referrers ?? []).map((r) => (
              <div key={r.host} className="flex items-center gap-2.5 text-sm">
                <span className="w-24 truncate">{referrerLabel(r.host)}</span>
                <Bar value={(Number(r.n) / refTotal) * 100} className="h-2 flex-1" />
                <span className="num w-10 text-right">{pct(Number(r.n) / refTotal)}</span>
              </div>
            ))
          ) : (
            <p className="text-sm text-muted">Inga besök än.</p>
          )}
        </Tile>
        <Tile title="Mest besökta sidor">
          {(s?.pages ?? []).map((r) => (
            <div key={r.path} className="flex justify-between gap-3 text-sm">
              <span className="truncate">{sitePageLabel(r.path)}</span>
              <span className="num">{num(Number(r.n))}</span>
            </div>
          ))}
        </Tile>
        <Tile title="Enhet">
          {(
            [
              ["mobile", "Mobil"],
              ["desktop", "Dator"],
              ["tablet", "Surfplatta"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm">
                <span>{label}</span>
                <span className="num">{pct(Number(s?.devices?.[key] ?? 0) / deviceTotal)}</span>
              </div>
              <Bar value={(Number(s?.devices?.[key] ?? 0) / deviceTotal) * 100} className="h-2" />
            </div>
          ))}
        </Tile>
        <Tile title="Land och tid">
          {(s?.countries ?? []).map((r) => (
            <div key={r.country} className="flex justify-between text-sm">
              <span>{r.country ? (COUNTRY.of(r.country) ?? r.country) : "Okänt"}</span>
              <span className="num">{pct(Number(r.n) / countryTotal)}</span>
            </div>
          ))}
          {peak && (
            <div className="mt-auto flex justify-between border-t border-surface-muted pt-2.5 text-sm">
              <span>Flest besök</span>
              <span className="num">
                kl. {String(peak.hour).padStart(2, "0")}–{String((peak.hour + 1) % 24).padStart(2, "0")}
              </span>
            </div>
          )}
        </Tile>
      </div>
    </>
  );
}
