import { redirect } from "next/navigation";
import { Suspense } from "react";

// Trupp › Frånvaro became Trupp › Tillgänglighet (TJ, 2026-12-27): the same
// absences, on the one availability page. Old links land there.
export default function AbsencePage({ params }: PageProps<"/klubb/[clubId]/trupp/franvaro">) {
  return (
    <Suspense fallback={null}>
      <Moved params={params} />
    </Suspense>
  );
}

async function Moved({ params }: Pick<PageProps<"/klubb/[clubId]/trupp/franvaro">, "params">): Promise<null> {
  const { clubId } = await params;
  redirect(`/klubb/${clubId}/trupp/tillganglighet`);
  return null;
}
