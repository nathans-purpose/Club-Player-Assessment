import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AmbientBackground } from "@/components/ambient-background";
import { MetalSymbol } from "@/components/metal-logo";
import { APP_NAME, MIN_PASSWORD_LENGTH } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { TEMP_PASSWORD_KEY } from "@/lib/temp-password";
import { signOut } from "../logga-in/actions";
import { ChangePasswordForm } from "./change-form";

export const metadata: Metadata = { title: `Välj ditt lösenord – ${APP_NAME}` };

// The first page after signing in with a temporary password from an
// invitation. The proxy keeps the person here until it is done (TJ, 2026-12-29).
export default function ChangePasswordPage() {
  return (
    <div className="relative flex flex-1 flex-col">
      <AmbientBackground />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-12">
        <MetalSymbol className="h-10 w-[2.6rem]" scale={1} speed={0.5} intro={false} />
        <div>
          <h1 className="text-2xl font-bold">Välj ditt eget lösenord</h1>
          <p className="mt-2 text-muted">
            Det tillfälliga lösenordet är förbrukat. Nästa gång loggar du in med din e-postadress och lösenordet du väljer
            här.
          </p>
        </div>
        <Suspense fallback={<div className="min-h-64" />}>
          <Content />
        </Suspense>
        <form action={signOut}>
          <button type="submit" className="min-h-11 text-sm font-medium text-muted underline hover:text-foreground">
            Logga ut
          </button>
        </form>
      </main>
    </div>
  );
}

async function Content() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/logga-in");
  if (!data.claims.app_metadata?.[TEMP_PASSWORD_KEY]) redirect("/");
  return <ChangePasswordForm email={String(data.claims.email ?? "")} minLength={MIN_PASSWORD_LENGTH} />;
}
