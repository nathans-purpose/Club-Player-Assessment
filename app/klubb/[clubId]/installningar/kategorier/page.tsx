import { redirect } from "next/navigation";
import { Suspense } from "react";

// Bedömningskategorier became part of Bedömning (TJ 2026-12-27); old links still work.
export default function CategoriesPage({ params }: PageProps<"/klubb/[clubId]/installningar/kategorier">) {
  return (
    <Suspense>
      <Moved params={params} />
    </Suspense>
  );
}

async function Moved({ params }: Pick<PageProps<"/klubb/[clubId]/installningar/kategorier">, "params">) {
  const { clubId } = await params;
  redirect(`/klubb/${clubId}/installningar/bedomning`);
  return null;
}
