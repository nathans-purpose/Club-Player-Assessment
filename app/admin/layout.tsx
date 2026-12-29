import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AmbientBackground } from "@/components/ambient-background";
import { RegiaLogo } from "@/components/brand";
import { APP_NAME } from "@/lib/config";
import { requireAdmin } from "@/lib/platform/admin";
import { AdminNav } from "./admin-nav";
import { btn } from "./ui";

export const metadata: Metadata = { title: `Admin – ${APP_NAME}` };

/**
 * The admin page of all of Regia (TJ, 2026-12-29): a page of its own, apart
 * from the clubs, for the people who run Regia. Superadmins also see Besökare,
 * Användning and Administratörer.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="relative flex flex-1 flex-col">
      <AmbientBackground />
      <header className="flex items-center gap-3 px-4 py-3 lg:px-7">
        <Link href="/admin" className="flex min-h-11 items-center gap-3" aria-label="Regia admin">
          <RegiaLogo className="h-7 w-auto" />
          <span className="border-l border-border pl-3 font-semibold text-muted">Admin</span>
        </Link>
        <div className="ml-auto flex gap-2">
          <Link href="/" className={`${btn} max-sm:hidden`}>
            Till föreningarna
          </Link>
          <Link href="/konto" className={btn}>
            Mitt konto
          </Link>
        </div>
      </header>
      <div className="flex flex-1 gap-6 px-4 pb-8 max-lg:flex-col max-lg:gap-4 lg:pr-7 lg:pl-4">
        <aside className="lg:w-56 lg:shrink-0">
          <Suspense fallback={null}>
            <Nav />
          </Suspense>
        </aside>
        <main className="flex min-w-0 flex-1 flex-col gap-4">
          <Suspense fallback={<p className="loading-note text-muted">Laddar …</p>}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}

async function Nav() {
  const { supabase, role } = await requireAdmin();
  const [{ count: newRequests }, { count: openReports }, { count: newAnswers }] = await Promise.all([
    supabase.from("contact_requests").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase.from("error_reports").select("id", { count: "exact", head: true }).is("handled_at", null),
    // Answers from people that no administrator has read yet.
    supabase.from("support_conversations").select("id", { count: "exact", head: true }).eq("admin_unread", true).is("closed_at", null),
  ]);
  return (
    <AdminNav
      groups={[
        {
          items: [
            { href: "/admin", label: "Översikt", icon: "home" },
            { href: "/admin/foreningar", label: "Föreningar", icon: "clubs" },
            { href: "/admin/forfragningar", label: "Förfrågningar", icon: "inbox", count: newRequests ?? 0 },
            { href: "/admin/inbjudningar", label: "Inbjudningar", icon: "send" },
            { href: "/admin/felanmalningar", label: "Felanmälningar", icon: "bug", count: openReports ?? 0, urgent: true },
            { href: "/admin/meddelanden", label: "Meddelanden", icon: "chat", count: newAnswers ?? 0 },
          ],
        },
        ...(role === "superadmin"
          ? [
              {
                heading: "Superadmin",
                items: [
                  { href: "/admin/besokare", label: "Besökare", icon: "chart" as const },
                  { href: "/admin/anvandning", label: "Användning", icon: "usage" as const },
                  { href: "/admin/administratorer", label: "Administratörer", icon: "people" as const },
                ],
              },
            ]
          : []),
      ]}
    />
  );
}
