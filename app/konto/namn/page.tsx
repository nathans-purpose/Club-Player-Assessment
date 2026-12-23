import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MetalSymbol } from "@/components/metal-logo";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { safeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";
import { NameForm } from "../name-form";

export const metadata: Metadata = { title: `Vad ska du kallas? – ${APP_NAME}` };

// Asked once, right after the first sign-in (and of older accounts that have
// no name yet): the name everyone else in the club sees instead of the address.
export default function ChooseNamePage({ searchParams }: PageProps<"/konto/namn">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-12">
      <MetalSymbol className="h-10 w-[2.6rem]" scale={1} speed={0.5} intro={false} />
      <div>
        <h1 className="text-2xl font-bold">{t("account.name.askTitle", "Vad ska du kallas?")}</h1>
        <p className="mt-2 text-muted">
          {t(
            "account.name.askIntro",
            "Skriv det namn du vill att andra i klubben ser, till exempel ditt för- och efternamn. Din e-postadress visas bara för dig.",
          )}
        </p>
      </div>
      <Suspense fallback={<div className="min-h-40" />}>
        <ChooseName searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ChooseName({ searchParams }: Pick<PageProps<"/konto/namn">, "searchParams">) {
  const { next: rawNext } = await searchParams;
  const next = safeNextPath(typeof rawNext === "string" ? rawNext : null);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/logga-in");

  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();

  return (
    <NameForm
      name={profile?.full_name ?? ""}
      next={next}
      copy={{
        label: t("account.name.label", "Namn"),
        hint: t("account.name.hint", "Du kan ändra det när du vill under Mitt konto."),
        save: t("account.name.continue", "Fortsätt"),
        saving: t("common.saving", "Sparar …"),
        saved: t("account.name.saved", "Namnet är sparat."),
      }}
    />
  );
}
