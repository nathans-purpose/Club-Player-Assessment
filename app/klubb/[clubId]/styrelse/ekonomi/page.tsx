import { redirect } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/klubb/[clubId]/styrelse/ekonomi">;

// Ekonomi moved to a menu item of its own: old links and bookmarks still lead there.
export default function OldFinancePage(props: Props) {
  return (
    <Suspense fallback={null}>
      <ToFinance {...props} />
    </Suspense>
  );
}

async function ToFinance({ params, searchParams }: Props): Promise<null> {
  const { clubId } = await params;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") query.set(key, value);
  redirect(`/klubb/${clubId}/ekonomi${query.size ? `?${query}` : ""}`);
}
