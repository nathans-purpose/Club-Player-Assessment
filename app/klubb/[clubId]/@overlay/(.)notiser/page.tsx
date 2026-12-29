import { Suspense } from "react";
import { t } from "@/lib/i18n";
import { NoticesView } from "../../notiser/page";
import { Overlay } from "../../overlay";

/** Notiser opened from the top bar: a layer over the page one is on (TJ, 2026-12-28). */
export default function NoticesOverlay({ params }: PageProps<"/klubb/[clubId]/notiser">) {
  return (
    <Overlay label={t("notices.title", "Notiser")} size="small">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 pt-4">
        <Suspense fallback={<p className="loading-note text-muted">{t("common.loading", "Laddar …")}</p>}>
          <Notices params={params} />
        </Suspense>
      </div>
    </Overlay>
  );
}

async function Notices({ params }: Pick<PageProps<"/klubb/[clubId]/notiser">, "params">) {
  const { clubId } = await params;
  return <NoticesView clubId={clubId} />;
}
