import { redirect } from "next/navigation";

// Ålder och kontrakt moved from Träning to Trupp; old links still work.
export default async function MovedDetailsPage({
  params,
}: PageProps<"/klubb/[clubId]/fys/alder">) {
  const { clubId } = await params;
  redirect(`/klubb/${clubId}/alder`);
}
