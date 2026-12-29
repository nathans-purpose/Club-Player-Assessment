import Link from "next/link";
import { isClubSignupOpen } from "@/lib/platform";
import { loadAdmins, loadHistory, logLine, requireAdmin, type ContactRequest, type RequestStatus } from "@/lib/platform/admin";
import { loadRequestAccounts } from "@/lib/support/data";
import { deleteRequest, setClubSignupOpen, setRequestStatus } from "../actions";
import { AssignSelect } from "../forms";
import { Choices, PageHead, Tile, btn, btnPrimary, btnQuiet, when } from "../ui";

const TABS: [RequestStatus, string][] = [
  ["new", "Nya"],
  ["contacted", "Kontaktade"],
  ["invited", "Inbjudna"],
  ["declined", "Nej tack"],
];

/** Requests from the start page's contact form, by status, each with an owner and its history. */
export default async function RequestsPage({ searchParams }: PageProps<"/admin/forfragningar">) {
  const { supabase, userId } = await requireAdmin("/admin/forfragningar");
  const sp = (await searchParams) as { status?: string; vem?: string };
  const status = (TABS.find(([s]) => s === sp.status)?.[0] ?? "new") as RequestStatus;
  const who = sp.vem === "mina" || sp.vem === "utan" ? sp.vem : "alla";
  const [{ data }, admins, signupOpen] = await Promise.all([
    supabase
      .from("contact_requests")
      .select("id, created_at, name, email, club, message, status, assigned_to")
      .order("created_at", { ascending: false })
      .returns<ContactRequest[]>(),
    loadAdmins(),
    isClubSignupOpen(supabase),
  ]);
  const all = data ?? [];
  const forWho = all.filter((r) => (who === "mina" ? r.assigned_to === userId : who === "utan" ? !r.assigned_to : true));
  const shown = forWho.filter((r) => r.status === status);
  const [history, accounts] = await Promise.all([loadHistory(shown.map((r) => r.id)), loadRequestAccounts(supabase)]);
  const href = (s: string, w: string) => `/admin/forfragningar?status=${s}${w === "alla" ? "" : `&vem=${w}`}`;

  return (
    <>
      <PageHead
        title="Förfrågningar"
        info="Det som skickats via Kontakta oss på startsidan. Ge varje förfrågan en ansvarig, så syns det vem som hanterar vad. Gör till inbjudan skapar en inbjudan med uppgifterna ifyllda. Förfrågningar raderas efter 12 månader."
      >
        <Choices
          items={[
            { href: href(status, "mina"), label: "Mina", on: who === "mina" },
            { href: href(status, "alla"), label: "Alla", on: who === "alla" },
            { href: href(status, "utan"), label: "Utan ansvarig", on: who === "utan" },
          ]}
        />
      </PageHead>
      <Choices
        items={TABS.map(([s, label]) => ({
          href: href(s, who),
          on: s === status,
          label: (
            <>
              {label} <span className="num text-muted">{forWho.filter((r) => r.status === s).length}</span>
            </>
          ),
        }))}
      />
      {shown.length ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {shown.map((r) => (
            <li key={r.id} className="card flex flex-col gap-3 p-5" data-testid="contact-request">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{r.club}</h2>
                <span className="num text-sm text-muted">{when(r.created_at)}</span>
              </div>
              <p className="font-medium [overflow-wrap:anywhere]">{r.name}</p>
              <p className="whitespace-pre-line text-muted [overflow-wrap:anywhere]">{r.message}</p>
              <AssignSelect id={r.id} kind="request" current={r.assigned_to} admins={admins} me={userId} />
              {(history.get(r.id) ?? []).length > 0 && (
                <div>
                  <h3 className="mb-1 text-sm text-muted">Händelser</h3>
                  <ul className="flex flex-col text-sm">
                    {(history.get(r.id) ?? []).map((e) => (
                      <li key={e.id} className="flex gap-3 border-t border-surface-muted py-1.5 first:border-0">
                        <span className="num w-24 shrink-0 text-muted">{when(e.at)}</span>
                        <span>{logLine(e)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-surface-muted pt-3">
                {r.status !== "invited" && (
                  <Link href={`/admin/inbjudningar?forfragan=${r.id}`} className={btnPrimary}>
                    Gör till inbjudan
                  </Link>
                )}
                <a href={`mailto:${r.email}`} className={btn}>
                  Mejla
                </a>
                {/* The address has an account in Regia: answer inside Regia. */}
                {accounts.has(r.id) && (
                  <Link href={`/admin/meddelanden?ny=1&forfragan=${r.id}`} className={btn}>
                    Skriv i Regia
                  </Link>
                )}
                {(["new", "contacted", "declined"] as const)
                  .filter((s) => s !== r.status)
                  .map((s) => (
                    <form key={s} action={setRequestStatus}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="status" value={s} />
                      <button type="submit" className={s === "declined" ? `${btnQuiet} text-danger` : btn}>
                        {s === "new" ? "Markera som ny" : s === "contacted" ? "Markera kontaktad" : "Nej tack"}
                      </button>
                    </form>
                  ))}
                <form action={deleteRequest} className="ml-auto">
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className={`${btnQuiet} text-muted`}>
                    Radera
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Tile>
          <p className="text-muted">Inga förfrågningar här.</p>
        </Tile>
      )}
      <Tile title="Vem kan skapa en förening?">
        <div className="flex flex-wrap items-center gap-4">
          <p className="flex-1" data-testid="signup-state">
            {signupOpen ? "Alla som loggar in kan skapa en egen förening." : "Bara den som har fått en inbjudan."}
          </p>
          <form action={setClubSignupOpen}>
            <input type="hidden" name="open" value={signupOpen ? "0" : "1"} />
            <button type="submit" className={btn}>
              {signupOpen ? "Stäng igen" : "Låt alla skapa föreningar"}
            </button>
          </form>
        </div>
      </Tile>
    </>
  );
}
