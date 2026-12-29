import { loadAdmins, requireSuperadmin, type LogEntry } from "@/lib/platform/admin";
import { removeAdmin } from "../actions";
import { AddAdminForm } from "../forms";
import { Avatar, Choices, PageHead, Tile, btnQuiet, when } from "../ui";

const KINDS = [
  ["", "Allt"],
  ["contact_request", "Förfrågningar"],
  ["error_report", "Felanmälningar"],
  ["club_invite", "Inbjudningar"],
  ["club_visit", "Besök i föreningar"],
  ["admin", "Administratörer"],
] as const;

/** Superadmin: every administrator's workload, the change log, and adding or removing administrators. */
export default async function AdminsPage({ searchParams }: PageProps<"/admin/administratorer">) {
  const { supabase, userId } = await requireSuperadmin("/admin/administratorer");
  const sp = (await searchParams) as { person?: string; typ?: string };
  const [admins, { data: work }] = await Promise.all([loadAdmins(), supabase.rpc("platform_admin_workload")]);
  const load = new Map(
    ((work ?? []) as { user_id: string; open_cases: number; done_30d: number; last_action: string | null }[]).map((w) => [w.user_id, w]),
  );
  let query = supabase
    .from("platform_audit_log")
    .select("id, at, actor_id, actor_name, action, subject_type, subject_id, club_id, summary, detail")
    .order("at", { ascending: false })
    .limit(80);
  if (sp.person) query = query.eq("actor_id", sp.person);
  if (sp.typ) query = query.eq("subject_type", sp.typ);
  const { data: log } = await query.returns<LogEntry[]>();
  const byId = new Map(admins.map((a) => [a.userId, a]));
  const href = (person?: string, typ?: string) =>
    `/admin/administratorer?${new URLSearchParams({ ...(person ? { person } : {}), ...(typ ? { typ } : {}) })}`;

  return (
    <>
      <PageHead
        title="Administratörer"
        info="Alla som driver Regia, vad var och en har på sitt bord och allt som har ändrats: förfrågningar, felanmälningar, inbjudningar, besök i föreningar och vem som är administratör. Det en administratör gör inne i en förening syns som ett besök, med det hen skrev när hen lämnade."
      />
      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <div className="flex flex-col gap-4">
          {admins.map((a) => {
            const w = load.get(a.userId);
            return (
              <Tile key={a.userId}>
                <div className="flex items-center gap-3">
                  <Avatar person={a} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{a.userId === userId ? `${a.name} (du)` : a.name}</div>
                    <div className="text-sm text-muted">
                      {a.role === "superadmin" ? "Superadmin" : "Administratör"} · senast {when(w?.last_action ?? a.lastSignIn)}
                    </div>
                  </div>
                  {a.userId !== userId && (
                    <form action={removeAdmin}>
                      <input type="hidden" name="id" value={a.userId} />
                      <button type="submit" className={`${btnQuiet} text-muted`}>
                        Ta bort
                      </button>
                    </form>
                  )}
                </div>
                <div className="flex gap-8">
                  <a href={href(a.userId, sp.typ)} className="hover:underline">
                    <div className="num text-2xl">{w?.open_cases ?? 0}</div>
                    <div className="text-sm text-muted">öppna ärenden</div>
                  </a>
                  <div>
                    <div className="num text-2xl">{w?.done_30d ?? 0}</div>
                    <div className="text-sm text-muted">klara, 30 dagar</div>
                  </div>
                </div>
              </Tile>
            );
          })}
          <Tile title="Lägg till administratör">
            <AddAdminForm />
          </Tile>
        </div>
        <Tile title="Ändringar">
          <div className="flex flex-col gap-2">
            <Choices
              items={[
                { href: href(undefined, sp.typ), label: "Alla", on: !sp.person },
                ...admins.map((a) => ({ href: href(a.userId, sp.typ), label: a.name, on: sp.person === a.userId })),
              ]}
            />
            <Choices items={KINDS.map(([k, label]) => ({ href: href(sp.person, k || undefined), label, on: (sp.typ ?? "") === k }))} />
          </div>
          {log?.length ? (
            <ul className="flex flex-col">
              {log.map((e) => (
                <li key={e.id} className="flex items-start gap-3 border-t border-surface-muted py-3 first:border-0">
                  <Avatar person={e.actor_id ? (byId.get(e.actor_id) ?? { userId: e.actor_id, name: e.actor_name ?? "?" }) : null} />
                  <div className="min-w-0 flex-1">
                    <p>
                      {e.actor_name ? <b className="font-semibold">{e.actor_name}</b> : null} {e.summary}
                    </p>
                    {e.detail?.note && (
                      <p className="mt-1 border-l-2 border-border pl-2.5 text-sm text-muted">{e.detail.note}</p>
                    )}
                  </div>
                  <span className="num shrink-0 text-sm text-muted">{when(e.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Inga ändringar än.</p>
          )}
        </Tile>
      </div>
    </>
  );
}
