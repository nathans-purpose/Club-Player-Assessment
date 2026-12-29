import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../../../logga-in/actions";
import { ClaimForm } from "./claim-form";

export const metadata: Metadata = { title: `Inbjudan – ${APP_NAME}` };

type Preview = { club_name: string; contact_name: string; state: "ok" | "accepted" | "used" | "expired" | "wrong_email" };

// An invitation from Regia to start a new club (Admin › Inbjudningar).
// Signed-out visitors are sent to the login page by the proxy and come back here.
export default function ClubInvitePage({ params }: PageProps<"/inbjudan/forening/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
      <p className="text-sm font-medium text-muted">{APP_NAME}</p>
      <Suspense fallback={<p className="loading-note text-muted">Laddar …</p>}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: Pick<PageProps<"/inbjudan/forening/[token]">, "params">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("club_invite_preview", { p_token: token });
  const preview = (data as Preview[] | null)?.[0];
  if (!preview) return <Message title="Inbjudan hittades inte" body="Kontrollera att du har kopierat hela länken." />;

  switch (preview.state) {
    case "used":
      return <Message title="Inbjudan har redan använts" body="Hör av dig till oss om du inte kommer in." home />;
    case "expired":
      return <Message title="Inbjudan har gått ut" body="Hör av dig till oss, så skickar vi en ny." />;
    case "wrong_email":
      return (
        <>
          <Message
            title="Inbjudan gäller en annan e-postadress"
            body={`Logga ut och logga in igen med adressen som inbjudan till ${preview.club_name} skickades till.`}
          />
          <form action={signOut}>
            <input type="hidden" name="next" value={`/inbjudan/forening/${token}`} />
            <button type="submit" className="min-h-11 w-full rounded-lg border border-border bg-surface px-4 font-medium hover:bg-surface-muted">
              Logga ut
            </button>
          </form>
        </>
      );
    case "accepted":
    case "ok":
      return (
        <>
          <div>
            <h1 className="text-2xl font-bold">Välkommen till Regia, {preview.contact_name}</h1>
            <p className="mt-2 text-muted">Du är inbjuden att starta {preview.club_name}. Du blir föreningens admin och bjuder sedan in era ledare.</p>
          </div>
          <ClaimForm token={token} submit={`Starta ${preview.club_name}`} />
        </>
      );
  }
}

function Message({ title, body, home = false }: { title: string; body: string; home?: boolean }) {
  return (
    <div>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted">{body}</p>
      {home && (
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-semibold text-on-primary hover:opacity-90">
          Till startsidan
        </Link>
      )}
    </div>
  );
}
