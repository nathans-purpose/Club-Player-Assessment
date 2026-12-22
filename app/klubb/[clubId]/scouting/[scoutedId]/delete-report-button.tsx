"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buttonDanger } from "../../spelide/ui";
import { deleteScoutReport } from "../actions";

export function DeleteReportButton({ clubId, reportId }: { clubId: string; reportId: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  if (!confirm) {
    return (
      <button type="button" className={buttonDanger} onClick={() => setConfirm(true)}>
        Ta bort
      </button>
    );
  }
  return (
    <button
      type="button"
      className={buttonDanger}
      disabled={pending}
      onClick={() =>
        start(async () => {
          await deleteScoutReport(clubId, reportId);
          router.replace("?");
          router.refresh();
        })
      }
    >
      Ja, ta bort rapporten
    </button>
  );
}
