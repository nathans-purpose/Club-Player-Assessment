import { requireSuperadmin } from "@/lib/platform/admin";
import { pageLabel, sectionLabel } from "@/lib/usage/paths";
import { PERIODS, periodOf } from "../period";
import { Bar, Choices, PageHead, Tile, minutes, num, pct } from "../ui";

type UsageStats = {
  active_users: number;
  all_users: number;
  visits: number;
  views: number;
  median_ms: number | null;
  devices: Record<string, number>;
  sections: { section: string; n: number; users: number }[];
  pages: { page: string; n: number }[];
  roles: { role: string; section: string; n: number }[];
  role_devices: { role: string; device: string; n: number }[];
  week_hours: { dow: number; hour: number; n: number }[];
  info: { tip: string; n: number }[];
};

const DAYS = ["Mån", "Tis", "Ons", "Tor", "Fre", "Lör", "Sön"];
const HOURS = Array.from({ length: 9 }, (_, i) => 6 + i * 2);

/** How the app is used (superadmin): per role and tab, never per named person. */
export default async function UsagePage({ searchParams }: PageProps<"/admin/anvandning">) {
  const { supabase } = await requireSuperadmin("/admin/anvandning");
  const { period } = (await searchParams) as { period?: string };
  const p = periodOf(period);
  const { data } = await supabase.rpc("app_usage_stats", { p_since: p.since.toISOString() });
  const s = (data ?? null) as UsageStats | null;
  const active = Number(s?.active_users ?? 0);
  const all = Number(s?.all_users ?? 0);
  const devTotal = Object.values(s?.devices ?? {}).reduce((a, b) => a + Number(b), 0);
  const mobileShare = devTotal ? Number(s?.devices?.mobile ?? 0) / devTotal : 0;
  const weeks = Math.max(1, p.n / 7);

  // Roles × tabs: how much of each role's use goes to each tab, darker = more.
  const sections = (s?.sections ?? []).slice(0, 10).map((x) => x.section);
  const roles = [...new Set((s?.roles ?? []).map((r) => r.role))];
  const roleTotal = new Map(roles.map((r) => [r, (s?.roles ?? []).filter((x) => x.role === r).reduce((a, x) => a + Number(x.n), 0)]));
  const share = (role: string, section: string) =>
    Number((s?.roles ?? []).find((x) => x.role === role && x.section === section)?.n ?? 0) / (roleTotal.get(role) || 1);
  const maxShare = Math.max(0.01, ...roles.flatMap((r) => sections.map((c) => share(r, c))));

  const pages = [...(s?.pages ?? [])];
  const most = pages.slice(0, 4);
  const least = pages.length > 6 ? pages.slice(-3).reverse() : [];
  const maxPage = Number(most[0]?.n ?? 1);

  const hourMax = Math.max(1, ...(s?.week_hours ?? []).map((x) => Number(x.n)));
  const at = (dow: number, hour: number) =>
    (s?.week_hours ?? []).filter((x) => x.dow === dow && (x.hour === hour || x.hour === hour + 1)).reduce((a, x) => a + Number(x.n), 0);

  const roleDevice = roles.slice(0, 5).map((role) => {
    const rows = (s?.role_devices ?? []).filter((x) => x.role === role);
    const total = rows.reduce((a, x) => a + Number(x.n), 0) || 1;
    return { role, mobile: Number(rows.find((x) => x.device === "mobile")?.n ?? 0) / total };
  });

  return (
    <>
      <PageHead
        title="Användning"
        info="Hur de som redan har tillgång använder appen: per roll och flik, aldrig per namngiven person. Besök är sidor med mindre än 30 minuter emellan. Tid per besök är ungefärlig och räknas bara när sidan syns. Besök från Regias administratörer inne i en förening räknas inte. Siffrorna börjar när mätningen slogs på."
      >
        <Choices items={PERIODS.map(([d, label]) => ({ href: `/admin/anvandning?period=${d}`, label, on: d === p.days }))} />
      </PageHead>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile title="Aktiva användare">
          <div className="num text-4xl leading-none">
            {num(active)} <span className="text-2xl text-muted">av {num(all)}</span>
          </div>
          <p className="text-sm text-muted">{all ? `${pct(active / all)} har varit inne` : "–"}</p>
        </Tile>
        <Tile title="Besök per person">
          <div className="num text-4xl leading-none">
            {active ? (Number(s?.visits ?? 0) / active / (p.n >= 7 ? weeks : 1)).toLocaleString("sv-SE", { maximumFractionDigits: 1 }) : "–"}
          </div>
          <p className="text-sm text-muted">{p.n >= 7 ? "i veckan" : "i dag"}</p>
        </Tile>
        <Tile title="Tid per besök">
          <div className="num text-4xl leading-none">{minutes(s?.median_ms)}</div>
          <p className="text-sm text-muted">mittvärde, ungefärlig</p>
        </Tile>
        <Tile title="Mobil · dator">
          <div className="num text-4xl leading-none">{devTotal ? `${Math.round(mobileShare * 100)} · ${100 - Math.round(mobileShare * 100)} %` : "–"}</div>
          <p className="text-sm text-muted">av sidvisningarna</p>
        </Tile>
      </div>
      <div className="grid gap-4 xl:grid-cols-4">
        <Tile title={<>Roller och flikar <span className="text-sm font-normal text-muted">mörkare = mer använd</span></>} className="xl:col-span-3">
          {roles.length && sections.length ? (
            <table className="w-full table-fixed border-separate border-spacing-1 text-sm">
              <thead>
                <tr>
                  <th className="w-32" />
                  {sections.map((c) => (
                    <th key={c} className="truncate pb-1 text-xs font-medium text-muted">
                      {sectionLabel(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r}>
                    <td className="truncate pr-2">{r}</td>
                    {sections.map((c) => {
                      const v = share(r, c);
                      return (
                        <td key={c} title={`${r} · ${sectionLabel(c)}: ${pct(v)}`}>
                          <div
                            className="h-8 rounded-md bg-primary"
                            style={{ opacity: v ? 0.12 + (v / maxShare) * 0.88 : 0.05 }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-muted">Inget uppmätt än.</p>
          )}
        </Tile>
        <Tile title="Mest använt">
          {most.map((x) => (
            <div key={x.page} className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-3 text-sm">
                <span className="truncate">{pageLabel(x.page)}</span>
                <span className="num">{num(Number(x.n))}</span>
              </div>
              <Bar value={(Number(x.n) / maxPage) * 100} />
            </div>
          ))}
          {least.length > 0 && (
            <>
              <h3 className="mt-2 font-semibold">Minst använt</h3>
              {least.map((x) => (
                <div key={x.page} className="flex justify-between gap-3 text-sm">
                  <span className="truncate">{pageLabel(x.page)}</span>
                  <span className="num text-danger">{num(Number(x.n))}</span>
                </div>
              ))}
            </>
          )}
        </Tile>
      </div>
      <div className="grid gap-4 xl:grid-cols-4">
        <Tile title="När används Regia" className="xl:col-span-2">
          <table className="w-full table-fixed border-separate border-spacing-0.5 text-xs">
            <thead>
              <tr>
                <th className="w-10" />
                {HOURS.map((h) => (
                  <th key={h} className="num font-medium text-muted">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((d, i) => (
                <tr key={d}>
                  <td className="pr-1.5 text-muted">{d}</td>
                  {HOURS.map((h) => {
                    const v = at(i + 1, h);
                    return (
                      <td key={h} title={`${d} kl. ${h}–${h + 2}: ${v}`}>
                        <div className="h-4 rounded bg-primary" style={{ opacity: 0.06 + (v / hourMax) * 0.94 }} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Tile>
        <Tile title="Mobil eller dator per roll">
          {roleDevice.map((r) => (
            <div key={r.role} className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-2 text-sm">
                <span className="truncate">{r.role}</span>
                <span className="num text-muted">{Math.round(r.mobile * 100)} % mobil</span>
              </div>
              <div className="flex h-2 overflow-hidden rounded-full">
                <i className="bg-primary" style={{ width: `${r.mobile * 100}%` }} />
                <i className="flex-1 bg-primary/35" />
              </div>
            </div>
          ))}
        </Tile>
        <Tile title="Lästa i-texter">
          {(s?.info ?? []).slice(0, 6).map((x) => {
            const [where, ...rest] = x.tip.split(" · ");
            return (
              <div key={x.tip} className="flex justify-between gap-3 text-sm">
                <span className="truncate">
                  {sectionLabel(where)}
                  {rest.length ? <span className="text-muted"> · {rest.join(" · ")}</span> : null}
                </span>
                <span className="num">{num(Number(x.n))}</span>
              </div>
            );
          })}
          {!(s?.info ?? []).length && <p className="text-sm text-muted">Ingen har öppnat en i-text än.</p>}
        </Tile>
      </div>
    </>
  );
}
