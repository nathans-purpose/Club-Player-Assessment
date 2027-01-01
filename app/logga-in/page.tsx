import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { AmbientBackground } from "@/components/ambient-background";
import { MetalSymbol } from "@/components/metal-logo";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { safeNextPath } from "@/lib/safe-redirect";
import { isGoogleLoginEnabled } from "@/lib/supabase/auth-settings";
import { createClient } from "@/lib/supabase/server";
import { loginCopy } from "./copy";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: `Logga in – ${APP_NAME}` };

const ERRORS: Record<string, string> = {
  google: "Inloggningen med Google misslyckades. Försök igen.",
  lank: "Länken är ogiltig eller har gått ut. Be om en ny nedan.",
};

export default function LoginPage({ searchParams }: PageProps<"/logga-in">) {
  return (
    <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 py-12">
      {/* The same background and glass card as inside the app. */}
      <AmbientBackground />
      <div className="card flex flex-col gap-7 px-6 py-8 sm:px-9 sm:py-10">
        <Suspense fallback={<LoginHeader invited={false} />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </div>
      <Link
        href="/"
        className="inline-flex min-h-11 items-center self-center rounded-md px-3 text-sm text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
      >
        {t("login.back", "← Till startsidan")}
      </Link>
    </main>
  );
}

/**
 * Logo, a small note that Regia is by invitation only, and the heading. Coming
 * from an invitation link, the note says what signing in leads to instead.
 */
function LoginHeader({ invited }: { invited: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <MetalSymbol className="h-14 w-14" scale={1} />
      <span className="sr-only">Regia</span>
      <h1 className="text-2xl font-bold">{t("login.title", "Logga in")}</h1>
      <p className="-mt-1 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/70 px-3 py-1 text-xs font-medium text-muted">
        <LockIcon />
        {invited
          ? t("login.invited.title", "Logga in för att gå med i klubben")
          : t("login.inviteOnly", "Endast via inbjudan")}
      </p>
    </div>
  );
}

function LockIcon() {
  return (
    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

// Reads the request (session and query string), so it streams in.
async function LoginContent({ searchParams }: Pick<PageProps<"/logga-in">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : undefined);
  const errorKey = typeof params.fel === "string" ? params.fel : undefined;
  const invited = next.startsWith("/inbjudan/");

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) redirect(next);
  const google = await isGoogleLoginEnabled();

  return (
    <>
      <LoginHeader invited={invited} />

      {params.konto === "raderat" && (
        <p role="status" className="rounded-xl border border-border bg-surface/70 p-3.5 text-sm" data-testid="account-deleted">
          {t("login.accountDeleted", "Ditt konto är raderat. Tack för tiden i Regia.")}
        </p>
      )}

      {errorKey && ERRORS[errorKey] && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/8 p-3.5 text-sm text-danger">
          {t(`login.error.${errorKey}`, ERRORS[errorKey])}
        </p>
      )}

      <LoginForm next={next} google={google} offerLink={invited || errorKey === "lank"} copy={loginCopy()} />
    </>
  );
}
