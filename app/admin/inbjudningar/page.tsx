import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { inviteState, requireAdmin, type ClubInvite, type ContactRequest } from "@/lib/platform/admin";
import { siteOrigin } from "@/lib/site-url";
import { renewInvite, revokeInvite } from "../actions";
import { InviteForm } from "../forms";
import { daysLeft } from "../period";
import { PageHead, Tag, Tile, btn, btnQuiet, shortDate, when } from "../ui";

/** Invitations for new clubs: create one (from a request or by hand) and follow them. */
export default async function InvitesPage({ searchParams }: PageProps<"/admin/inbjudningar">) {
  const { supabase } = await requireAdmin("/admin/inbjudningar");
  const sp = (await searchParams) as { forfragan?: string; ny?: string };
  const [{ data }, { data: request }] = await Promise.all([
    supabase.from("platform_club_invites").select("*").order("created_at", { ascending: false }).returns<ClubInvite[]>(),
    sp.forfragan
      ? supabase
          .from("contact_requests")
          .select("id, created_at, name, email, club, message, status, assigned_to")
          .eq("id", sp.forfragan)
          .maybeSingle<ContactRequest>()
      : Promise.resolve({ data: null }),
  ]);
  const invites = data ?? [];
  const base = await siteOrigin();
  const link = (i: ClubInvite) => `${base}/inbjudan/forening/${i.token}`;
  const fresh = sp.ny ? invites.find((i) => i.id === sp.ny) : undefined;

  return (
    <>
      <PageHead
        title="Inbjudningar"
        info="En inbjudan låter en person starta en ny förening i Regia, fast att det annars är stängt. Inget mejl skickas automatiskt: kopiera länken och skicka den själv. Personen loggar in med adressen inbjudan gäller och skapar föreningen."
      />
      {fresh && (
        <div role="status" className="card flex flex-wrap items-center gap-3 border-primary/30 p-4">
          <p className="flex-1 font-medium">Inbjudan till {fresh.club_name} är klar. Kopiera länken och skicka den till {fresh.contact_name}.</p>
          <CopyButton value={link(fresh)} label="Kopiera länk" copiedLabel="Kopierad" className={btn} />
        </div>
      )}
      <div className="grid flex-1 gap-4 lg:grid-cols-[1fr_2fr]">
        <Tile title="Bjud in en förening">
          <InviteForm
            key={request?.id ?? "new"}
            defaults={
              request
                ? {
                    club: request.club,
                    contact: request.name,
                    email: request.email,
                    request: request.id,
                    requestLabel: `Från förfrågan ${shortDate(request.created_at)}`,
                  }
                : {}
            }
          />
        </Tile>
        <Tile>
          {invites.length ? (
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="text-sm text-muted">
                <tr>
                  <th className="px-2.5 pb-2 font-medium">Förening</th>
                  <th className="px-2.5 pb-2 font-medium max-md:hidden">Kontaktperson</th>
                  <th className="w-20 px-2.5 pb-2 font-medium max-sm:hidden">Skapad</th>
                  <th className="w-44 px-2.5 pb-2 font-medium">Status</th>
                  <th className="w-40 px-2.5 pb-2" />
                </tr>
              </thead>
              <tbody>
                {invites.map((i) => {
                  const state = inviteState(i);
                  return (
                    <tr key={i.id} className="border-t border-surface-muted">
                      <td className="truncate px-2.5 py-3 font-medium">{i.club_name}</td>
                      <td className="truncate px-2.5 max-md:hidden">{i.contact_name}</td>
                      <td className="num px-2.5 text-sm text-muted max-sm:hidden">{shortDate(i.created_at)}</td>
                      <td className="px-2.5">
                        {state === "waiting" && <Tag tone="yellow">Väntar · {daysLeft(i.expires_at)} dagar kvar</Tag>}
                        {state === "accepted" && <Tag tone="green">Tackat ja {when(i.accepted_at, { withTime: false })}</Tag>}
                        {state === "started" && <Tag tone="green">Föreningen är skapad</Tag>}
                        {state === "expired" && <Tag tone="red">{i.revoked_at ? "Tillbakadragen" : "Har gått ut"}</Tag>}
                      </td>
                      <td className="px-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          {state === "waiting" && (
                            <>
                              <CopyButton value={link(i)} label="Kopiera länk" copiedLabel="Kopierad" className={btn} />
                              <form action={revokeInvite}>
                                <input type="hidden" name="id" value={i.id} />
                                <button type="submit" className={`${btnQuiet} text-muted`} title="Dra tillbaka">
                                  ✕<span className="sr-only">Dra tillbaka</span>
                                </button>
                              </form>
                            </>
                          )}
                          {state === "started" && i.club_id && (
                            <Link href={`/admin/foreningar?klubb=${i.club_id}`} className={btn}>
                              Öppna föreningen
                            </Link>
                          )}
                          {state === "expired" && (
                            <form action={renewInvite}>
                              <input type="hidden" name="id" value={i.id} />
                              <button type="submit" className={btn}>
                                Förnya
                              </button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="text-muted">Inga inbjudningar än.</p>
          )}
        </Tile>
      </div>
    </>
  );
}
