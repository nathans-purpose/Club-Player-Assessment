import { redirect } from "next/navigation";
import { Suspense } from "react";

// The club's front door is Hem (the overview).
export default function ClubPage({ params }: PageProps<"/klubb/[clubId]">) {
  return (
    <Suspense fallback={null}>
      <ToHome params={params} />
    </Suspense>
  );
}

async function ToHome({ params }: Pick<PageProps<"/klubb/[clubId]">, "params">): Promise<null> {
  const { clubId } = await params;
  redirect(`/klubb/${clubId}/oversikt`);
  return null;
}
