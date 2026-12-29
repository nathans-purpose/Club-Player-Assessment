import { redirect } from "next/navigation";

// Moved to the admin page (TJ, 2026-12-29).
export default function OldReportsPage() {
  redirect("/admin/felanmalningar");
}
