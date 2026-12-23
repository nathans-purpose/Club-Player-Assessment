import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { isClubSignupOpen, isPlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { deleteRequest, setClubSignupOpen, setHandled } from "./actions";

export const metadata: Metadata = { title: `Förfrågningar – ${APP_NAME}` };

type ContactRequest = {
  id: string;
  created_at: string;
  name: string;
  email: string;
  club: string;
  message: string;
  handled_at: string | null;
};

const button =
  "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink";

/**
 * Requests from the start page's contact form, for the people who run Regia
 * (public.platform_admins). Everyone else gets "not found".
 */
export default function RequestsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-12">
      <div>
        <Link href="/" className="text-sm font-medium text-muted underline underline-offset-2">
          {t("account.back", "Till startsidan")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t("requests.title", "Förfrågningar från föreningar")}</h1>
        <p className="mt-2 text-muted">
          {t(
            "requests.intro",
            "Det som skickats via Kontakta oss på startsidan. Bara du ser det. Radera en förfrågan när ärendet är klart.",
          )}
        </p>
      </div>
      <Suspense fallback={<div className="min-h-80" />}>
        <Requests />
      </Suspense>
    </main>
  );
}

async function Requests() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/logga-in?next=/forfragningar");
  if (!(await isPlatformAdmin(supabase))) notFound();

  const [{ data }, signupOpen] = await Promise.all([
    supabase
      .from("contact_requests")
      .select("id, created_at, name, email, club, message, handled_at")
      .order("created_at", { ascending: false })
      .returns<ContactRequest[]>(),
    isClubSignupOpen(supabase),
  ]);
  const requests = data ?? [];
  const open = requests.filter((r) => !r.handled_at);
  const handled = requests.filter((r) => r.handled_at);
  const date = new Intl.DateTimeFormat("sv-SE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Stockholm",
  });

  const item = (r: ContactRequest) => (
    <li key={r.id} className="card flex flex-col gap-3 p-5" data-testid="contact-request">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">{r.club}</h3>
        <span className="num text-sm text-muted">{date.format(new Date(r.created_at))}</span>
      </div>
      <p className="text-sm [overflow-wrap:anywhere]">
        <span className="font-medium">{r.name}</span>
        {" · "}
        <a href={`mailto:${r.email}`} className="font-medium text-primary-ink underline">
          {r.email}
        </a>
      </p>
      <p className="whitespace-pre-line text-muted [overflow-wrap:anywhere]">{r.message}</p>
      <div className="flex flex-wrap gap-1 border-t border-border pt-2">
        <form action={setHandled}>
          <input type="hidden" name="id" value={r.id} />
          <input type="hidden" name="handled" value={r.handled_at ? "0" : "1"} />
          <button type="submit" className={button}>
            {r.handled_at
              ? t("requests.reopen", "Markera som ny")
              : t("requests.handled", "Markera som besvarad")}
          </button>
        </form>
        <form action={deleteRequest}>
          <input type="hidden" name="id" value={r.id} />
          <button type="submit" className={`${button} text-danger`}>
            {t("requests.delete", "Radera")}
          </button>
        </form>
      </div>
    </li>
  );

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="new-heading" className="flex flex-col gap-3">
        <h2 id="new-heading" className="text-lg font-semibold">
          {t("requests.new", "Nya")} <span className="num text-muted">({open.length})</span>
        </h2>
        {open.length > 0 ? (
          <ul className="flex flex-col gap-3">{open.map(item)}</ul>
        ) : (
          <p className="text-muted">{t("requests.empty", "Inga nya förfrågningar.")}</p>
        )}
      </section>

      {handled.length > 0 && (
        <section aria-labelledby="handled-heading" className="flex flex-col gap-3">
          <h2 id="handled-heading" className="text-lg font-semibold">
            {t("requests.done", "Besvarade")} <span className="num text-muted">({handled.length})</span>
          </h2>
          <ul className="flex flex-col gap-3 opacity-80">{handled.map(item)}</ul>
        </section>
      )}

      <section aria-labelledby="signup-heading" className="flex flex-col gap-2 border-t border-border pt-6">
        <h2 id="signup-heading" className="text-lg font-semibold">
          {t("requests.signup.title", "Vem kan skapa en förening?")}
        </h2>
        <p className="text-muted" data-testid="signup-state">
          {signupOpen
            ? t("requests.signup.open", "Alla som loggar in kan skapa en egen förening.")
            : t(
                "requests.signup.closed",
                "Bara du. Andra kommer in genom en inbjudan från en förening du har skapat.",
              )}
        </p>
        <form action={setClubSignupOpen}>
          <input type="hidden" name="open" value={signupOpen ? "0" : "1"} />
          <button type="submit" className={`${button} border border-border`}>
            {signupOpen
              ? t("requests.signup.close", "Stäng igen")
              : t("requests.signup.openButton", "Låt alla skapa föreningar")}
          </button>
        </form>
      </section>
    </div>
  );
}
