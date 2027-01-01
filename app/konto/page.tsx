import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { APP_NAME, MIN_PASSWORD_LENGTH } from "@/lib/config";
import { t } from "@/lib/i18n";
import { isPlatformAdmin } from "@/lib/platform";
import { createClient } from "@/lib/supabase/server";
import { InfoTip } from "@/components/info-tip";
import { DeleteAccount } from "./delete-account";
import { NameForm } from "./name-form";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: `Mitt konto – ${APP_NAME}` };

export default function AccountPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-12">
      <div>
        <Link href="/" className="text-sm font-medium text-muted underline underline-offset-2">
          {t("account.back", "Till startsidan")}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t("account.title", "Mitt konto")}</h1>
      </div>
      <Suspense fallback={<div className="min-h-80" />}>
        <AccountContent />
      </Suspense>
    </main>
  );
}

// Reads the session, so it streams in.
async function AccountContent() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email;
  if (!data?.claims) redirect("/logga-in?next=/konto");
  const [{ data: profile }, platformAdmin, { data: blockerRows }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", data.claims.sub).maybeSingle(),
    isPlatformAdmin(supabase),
    supabase.rpc("account_deletion_blockers"),
  ]);
  const blockers = (blockerRows ?? []) as { kind: "sole_admin" | "last_platform_admin"; club_id: string | null; club_name: string | null }[];

  return (
    <div className="flex flex-col gap-10">
      {platformAdmin && (
        <Link href="/admin" className="card flex min-h-11 items-center justify-between px-4 py-3 font-medium">
          {t("home.admin", "Admin")} <span aria-hidden="true">›</span>
        </Link>
      )}
      <section aria-labelledby="name-heading" className="flex flex-col gap-3">
        <h2 id="name-heading" className="text-lg font-semibold">
          {t("account.name.title", "Ditt namn")}
        </h2>
        <p className="text-muted">
          {t("account.name.intro", "Så här ser andra i klubben dig. Din e-postadress visas aldrig för någon annan.")}
        </p>
        <NameForm
          name={profile?.full_name ?? ""}
          copy={{
            label: t("account.name.label", "Namn"),
            hint: t("account.name.hint2", "Till exempel ditt för- och efternamn."),
            save: t("account.name.save", "Spara namn"),
            saving: t("common.saving", "Sparar …"),
            saved: t("account.name.saved", "Namnet är sparat."),
          }}
        />
      </section>

      <section aria-labelledby="email-heading" className="flex flex-col gap-1">
        <h2 id="email-heading" className="text-lg font-semibold">
          {t("account.email.title", "E-postadress")}
        </h2>
        <p className="font-medium [overflow-wrap:anywhere]">{email}</p>
        <p className="text-sm text-muted">
          {t("account.email.private", "Bara du ser din e-postadress. Du loggar in med den.")}
        </p>
      </section>

      <section aria-labelledby="password-heading" className="flex flex-col gap-3">
        <h2 id="password-heading" className="text-lg font-semibold">
          {t("account.password.title", "Lösenord")}
        </h2>
        <p className="text-muted">
          {t(
            "account.password.intro",
            "Med ett lösenord loggar du in direkt med {email} och lösenordet, utan att vänta på en länk i e-posten. Inloggningslänken fungerar fortfarande, till exempel om du glömmer lösenordet.",
          ).replace("{email}", email ?? "")}
        </p>
        <PasswordForm
          email={email ?? ""}
          copy={{
            password: t("account.password.new", "Nytt lösenord"),
            confirm: t("account.password.confirm", "Skriv lösenordet igen"),
            hint: t("account.password.hint", "Minst {min} tecken.").replace("{min}", String(MIN_PASSWORD_LENGTH)),
            save: t("account.password.save", "Spara lösenord"),
            saving: t("common.saving", "Sparar …"),
            saved: t("account.password.saved", "Lösenordet är sparat. Nästa gång kan du logga in med det."),
          }}
        />
      </section>
      <section aria-labelledby="delete-heading" id="radera" className="flex scroll-mt-6 flex-col gap-3 border-t border-border pt-8">
        <div className="flex items-center gap-2">
          <h2 id="delete-heading" className="text-lg font-semibold">
            {t("account.delete.title", "Radera mitt konto")}
          </h2>
          <InfoTip label={t("account.delete.about", "Om att radera kontot")}>
            {t(
              "account.delete.info",
              "Ditt konto, ditt namn och din e-postadress tas bort för gott, och du försvinner ur alla klubbar du är med i. Dina bedömningar av spelare, dina felanmälningar och dina meddelanden till Regia raderas också. Det går inte att ångra.",
            )}
          </InfoTip>
        </div>
        {blockers.length > 0 && (
          <div role="note" className="card-muted flex flex-col gap-2 p-4 text-sm" data-testid="delete-blockers">
            <p className="font-semibold">{t("account.delete.blocked", "Först behöver du")}</p>
            <ul className="flex flex-col gap-1.5">
              {blockers.map((b) =>
                b.kind === "sole_admin" && b.club_id ? (
                  <li key={b.club_id}>
                    {t("account.delete.soleAdmin", "göra någon annan till admin i {club}, eller radera klubben.").replace(
                      "{club}",
                      b.club_name ?? "",
                    )}{" "}
                    <Link href={`/klubb/${b.club_id}/installningar/ledare`} className="font-medium text-primary-ink underline">
                      {t("account.delete.leaders", "Ledare")}
                    </Link>
                    {" · "}
                    <Link href={`/klubb/${b.club_id}/installningar/data`} className="font-medium text-primary-ink underline">
                      {t("account.delete.data", "Radera klubben")}
                    </Link>
                  </li>
                ) : (
                  <li key="platform">{t("account.delete.lastPlatformAdmin", "lägga till en till administratör för Regia.")}</li>
                ),
              )}
            </ul>
          </div>
        )}
        <DeleteAccount
          word="RADERA"
          disabled={blockers.length > 0}
          copy={{
            open: t("account.delete.open", "Radera mitt konto"),
            confirmTitle: t("account.delete.confirmTitle", "Radera ditt konto för gott?"),
            confirmBody: t(
              "account.delete.confirmBody",
              "Ditt konto, namn och din e-postadress tas bort och du loggas ut. Det går inte att ångra.",
            ),
            wordLabel: t("account.delete.wordLabel", "Skriv {word} för att bekräfta"),
            confirm: t("account.delete.confirm", "Radera kontot"),
            cancel: t("common.cancel", "Avbryt"),
          }}
        />
      </section>
    </div>
  );
}
