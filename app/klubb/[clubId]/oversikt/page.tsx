import { redirect } from "next/navigation";
import { Suspense } from "react";

// Lagbild moved out of Trupp into Datahub. Old links and bookmarks still work.
export default function OldOverviewPage({ params, searchParams }: PageProps<"/klubb/[clubId]/oversikt">) {
  return (
    <Suspense fallback={null}>
      <ToDatahub params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ToDatahub({ params, searchParams }: PageProps<"/klubb/[clubId]/oversikt">): Promise<null> {
  const { clubId } = await params;
  const { flik } = await searchParams;
  redirect(`/klubb/${clubId}/datahub${flik === "data" ? "?flik=data" : ""}`);
  return null;
}
