import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { MessagesView } from "../../meddelanden/messages-view";
import { Overlay } from "../../overlay";

/** Meddelanden opened from the top bar: a layer over the page one is on (TJ, 2026-12-28). */
export default function MessagesOverlay({ params, searchParams }: PageProps<"/klubb/[clubId]/meddelanden">) {
  return (
    <Overlay label={t("messages.title", "Meddelanden")}>
      <div className="flex min-h-0 flex-1 flex-col p-(--home-gap) max-sm:p-0 max-sm:[&_.card]:rounded-none max-sm:[&_[data-overlay-head]]:pr-14 max-sm:[&_[data-overlay-head]]:pl-3 sm:pr-16">
        <Suspense fallback={<p className="loading-note p-4 text-muted">{t("common.loading", "Laddar …")}</p>}>
          <Messages params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </Overlay>
  );
}

async function Messages({ params, searchParams }: Pick<PageProps<"/klubb/[clubId]/meddelanden">, "params" | "searchParams">) {
  const { clubId } = await params;
  return <MessagesView clubId={clubId} query={await searchParams} overlay />;
}
