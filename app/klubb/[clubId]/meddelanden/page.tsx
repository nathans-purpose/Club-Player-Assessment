import type { Metadata } from "next";
import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { t } from "@/lib/i18n";
import { MessagesView } from "./messages-view";

export const metadata: Metadata = { title: `Meddelanden – ${APP_NAME}` };

/** Meddelanden as a page of its own: opened from a link or a reload. From the top bar it opens as a layer over the page instead. */
export default function MessagesPage({ params, searchParams }: PageProps<"/klubb/[clubId]/meddelanden">) {
  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-(--home-gap) p-(--home-gap) max-lg:h-dvh sm:px-4 lg:min-h-0 lg:flex-1">
      <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
        <Messages params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Messages({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/meddelanden">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <MessagesView clubId={clubId} query={await searchParams} />;
}
