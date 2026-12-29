import Link from "next/link";
import {
  inviteState,
  isStuck,
  loadAdmins,
  loadPlatformClubs,
  requireAdmin,
  type ClubInvite,
  type ContactRequest,
  type ErrorReportRow,
} from "@/lib/platform/admin";
import { daysAgo, lastDays } from "./period";
import { Avatar, Columns, PageHead, Spark, Tag, Tile, num, when } from "./ui";

const STATUS: Record<ContactRequest["status"], [string, "green" | "yellow" | "grey" | "red"]> = {
  new: ["Ny", "green"],
  contacted: ["Kontaktad", "yellow"],
  invited: ["Inbjuden", "grey"],
  declined: ["Nej tack", "grey"],
};

/** Översikt: what waits for you, the clubs, the latest cases and, for the superadmin, the website. */
export default async function AdminOverview() {
  const { supabase, userId, role } = await requireAdmin("/admin");
  const [admins, clubs, requests, reports, invites, activity, site] = await Promise.all([
    loadAdmins(),
    loadPlatformClubs(),
    supabase
      .from("contact_requests")
      .select("id, created_at, name, email, club, message, status, assigned_to")
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<ContactRequest[]>(),
    supabase
      .from("error_reports")
      .select("id, created_at, reporter_name, club_id, club_name, page, message, handled_at, assigned_to")
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<ErrorReportRow[]>(),
    supabase.from("platform_club_invites").select("*").returns<ClubInvite[]>(),
    supabase.rpc("platform_activity"),
    role === "superadmin"
      ? supabase.rpc("site_stats", { p_since: daysAgo(30) })
      : Promise.resolve({ data: null }),
  ]);
  const byId = new Map(admins.map((a) => [a.userId, a]));
  const req = requests.data ?? [];
  const rep = reports.data ?? [];
  const openReq = req.filter((r) => r.status === "new" || r.status === "contacted");
  const openRep = rep.filter((r) => !r.handled_at);
  const mine = openReq.filter((r) => r.assigned_to === userId).length + openRep.filter((r) => r.assigned_to === userId).length;
  const ownerless = openReq.filter((r) => !r.assigned_to).length + openRep.filter((r) => !r.assigned_to).length;
  const waitingInvites = (invites.data ?? []).filter((i) => inviteState(i) === "waiting").length;
  const stuck = clubs.filter((c) => isStuck(c));
  const act = (activity.data ?? { users: 0, active_7d: 0, weeks: [] }) as {
    users: number;
    active_7d: number;
    weeks: { week: string; users: number }[];
  };
  const weekNo = (iso: string) => {
    const d = new Date(iso);
    const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)));
    const first = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    return 1 + Math.round(((t.getTime() - first.getTime()) / 86_400_000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  };

  const waiting = [
    { label: "Mina ärenden", n: mine, href: "/admin/forfragningar?vem=mina", dot: "bg-primary" },
    { label: "Utan ansvarig", n: ownerless, href: "/admin/forfragningar?vem=utan", dot: "bg-danger" },
    { label: "Inbjudningar utan svar", n: waitingInvites, href: "/admin/inbjudningar", dot: "bg-amber-600" },
    { label: "Fastnat i uppstarten", n: stuck.length, href: "/admin/foreningar", dot: "bg-amber-600" },
  ];

  const perDay = ((site.data as { per_day?: { day: string; n: number }[] } | null)?.per_day ?? []).map((d) => ({
    day: d.day,
    n: Number(d.n),
  }));
  const days30 = lastDays(30);
  const todayKey = days30[29];
  const sumSince = (days: number) => {
    const from = days30[30 - days];
    return perDay.filter((d) => d.day >= from).reduce((s, d) => s + d.n, 0);
  };
  const last14 = days30.slice(-14).map((key) => perDay.find((d) => d.day === key)?.n ?? 0);

  return (
    <>
      <PageHead
        title="Översikt"
        info="Det som väntar på dig och läget i föreningarna. Ärenden är förfrågningar och felanmälningar; de du är ansvarig för räknas som dina."
      />
      <div className="grid flex-1 gap-4 lg:grid-cols-3 lg:grid-rows-2">
        <Tile title="Väntar på dig">
          <ul className="flex flex-col">
            {waiting.map((w) => (
              <li key={w.label} className="border-t border-surface-muted first:border-0">
                <Link href={w.href} className="flex min-h-12 items-center gap-3 rounded-lg hover:bg-surface-muted/60">
                  <span className={`size-2 rounded-full ${w.dot}`} aria-hidden />
                  <span className="flex-1 font-medium">{w.label}</span>
                  <span className="num text-xl">{w.n}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Tile>
        <Tile title="Föreningar" action={<Link href="/admin/foreningar">Alla föreningar</Link>} className="lg:col-span-2">
          <div className="flex flex-wrap gap-x-10 gap-y-3">
            {[
              [clubs.length, "föreningar"],
              [clubs.reduce((s, c) => s + c.teams, 0), "lag"],
              [act.users, "användare"],
              [act.active_7d, "inne senaste veckan"],
            ].map(([n, label]) => (
              <div key={label}>
                <div className="num text-4xl leading-none">{num(Number(n))}</div>
                <div className="mt-1.5 text-sm text-muted">{label}</div>
              </div>
            ))}
          </div>
          <Columns
            className="min-h-32 flex-1"
            values={act.weeks.map((w) => Number(w.users))}
            labels={act.weeks.map((w) => `v${weekNo(w.week)}`)}
          />
        </Tile>
        <Tile title="Förfrågningar" action={<Link href="/admin/forfragningar">Alla</Link>}>
          {req.length ? (
            <ul className="flex flex-col">
              {req.slice(0, 4).map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-surface-muted py-2.5 first:border-0">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.club}</div>
                    <div className="text-sm text-muted">{when(r.created_at, { withTime: false })}</div>
                  </div>
                  <Tag tone={STATUS[r.status][1]}>{STATUS[r.status][0]}</Tag>
                  <Avatar person={r.assigned_to ? (byId.get(r.assigned_to) ?? null) : null} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Inga förfrågningar än.</p>
          )}
        </Tile>
        <Tile title="Felanmälningar" action={<Link href="/admin/felanmalningar">Alla</Link>}>
          {openRep.length ? (
            <ul className="flex flex-col">
              {openRep.slice(0, 4).map((r) => (
                <li key={r.id} className="flex items-center gap-3 border-t border-surface-muted py-2.5 first:border-0">
                  <span className="size-2 shrink-0 rounded-full bg-danger" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.message || "Utan text"}</div>
                    <div className="truncate text-sm text-muted">
                      {[r.club_name, when(r.created_at)].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <Avatar person={r.assigned_to ? (byId.get(r.assigned_to) ?? null) : null} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Inga öppna felanmälningar.</p>
          )}
        </Tile>
        {role === "superadmin" ? (
          <Tile title="Hemsidan" action={<Link href="/admin/besokare">Besökare</Link>}>
            <div className="flex gap-7">
              {[
                [perDay.find((d) => d.day === todayKey)?.n ?? 0, "i dag"],
                [sumSince(7), "7 dagar"],
                [sumSince(30), "30 dagar"],
              ].map(([n, label]) => (
                <div key={label}>
                  <div className="num text-3xl leading-none">{num(Number(n))}</div>
                  <div className="mt-1 text-sm text-muted">{label}</div>
                </div>
              ))}
            </div>
            <Spark values={last14} className="min-h-20 flex-1" />
          </Tile>
        ) : (
          <Tile title="Behöver hjälp" action={<Link href="/admin/foreningar">Föreningar</Link>}>
            {stuck.length ? (
              <ul className="flex flex-col">
                {stuck.slice(0, 4).map((c) => (
                  <li key={c.id} className="border-t border-surface-muted py-2.5 first:border-0">
                    <Link href={`/admin/foreningar?klubb=${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    <div className="text-sm text-amber-800 dark:text-amber-200">
                      {c.lastActive ? `Senast inne ${when(c.lastActive, { withTime: false })}` : "Ingen har varit inne än"}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">Alla föreningar är igång.</p>
            )}
          </Tile>
        )}
      </div>
    </>
  );
}
