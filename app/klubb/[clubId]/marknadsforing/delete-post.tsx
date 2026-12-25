"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deletePost } from "./actions";

/** Removes a post from Regia after asking. A published one stays on Instagram. */
export function DeletePost({ clubId, postId, published }: { clubId: string; postId: string; published: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-danger hover:bg-surface-muted"
      >
        Ta bort
      </button>
      {error && (
        <p role="alert" className="w-full text-center text-xs font-medium text-danger">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={open}
        title="Ta bort inlägget?"
        confirmLabel="Ta bort"
        cancelLabel="Avbryt"
        pending={pending}
        onCancel={() => setOpen(false)}
        onConfirm={() =>
          start(async () => {
            const result = await deletePost(clubId, postId);
            setOpen(false);
            if (!result.ok) return setError(result.message);
            router.push(`/klubb/${clubId}/marknadsforing/planerat`);
          })
        }
      >
        <p>
          {published
            ? "Det tas bort ur Regia men ligger kvar på Instagram. Ta bort det i Instagram-appen om det ska bort där också."
            : "Inlägget och dess bilder tas bort. Det går inte att ångra."}
        </p>
      </ConfirmDialog>
    </>
  );
}
