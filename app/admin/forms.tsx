"use client";

import { useActionState, useRef } from "react";
import { InviteOutcomes } from "@/components/invite-outcomes";
import {
  addAdmin,
  assignCase,
  createClubInvite,
  renewClubInviteLogin,
  type AdminFormState,
  type InviteFormState,
  type RenewClubLoginState,
} from "./actions";
import { btn, btnPrimary, input } from "./ui";

/** Ansvarig: choosing a name saves at once. */
export function AssignSelect({
  id,
  kind,
  current,
  admins,
  me,
}: {
  id: string;
  kind: "request" | "report" | "conversation";
  current: string | null;
  admins: { userId: string; name: string }[];
  me: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={assignCase} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <label className="text-sm text-muted" htmlFor={`owner-${id}`}>
        Ansvarig
      </label>
      <select
        id={`owner-${id}`}
        name="to"
        defaultValue={current ?? ""}
        onChange={() => form.current?.requestSubmit()}
        className="min-h-10 rounded-lg border border-border bg-surface px-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary-ink"
      >
        <option value="">Ingen ansvarig</option>
        {admins.map((a) => (
          <option key={a.userId} value={a.userId}>
            {a.userId === me ? `${a.name} (du)` : a.name}
          </option>
        ))}
      </select>
    </form>
  );
}

export function InviteForm({
  defaults,
}: {
  defaults: { club?: string; contact?: string; email?: string; request?: string; requestLabel?: string };
}) {
  const [state, action, pending] = useActionState<InviteFormState, FormData>(createClubInvite, { status: "idle" });
  if (state.status === "done" && state.outcome) {
    // Shown once: the temporary password is not kept anywhere.
    return (
      <div className="flex flex-1 flex-col gap-3.5" role="status">
        <p className="font-medium">Inbjudan är klar. Skicka inloggningsuppgifterna, de visas bara nu.</p>
        <InviteOutcomes outcomes={[state.outcome]} />
        <a href="/admin/inbjudningar" className={`${btn} mt-auto self-start`}>
          Ny inbjudan
        </a>
      </div>
    );
  }
  const field = (name: string, label: string, value?: string, type = "text") => (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-muted">{label}</span>
      <input name={name} type={type} required defaultValue={value} className={input} autoComplete="off" />
    </label>
  );
  return (
    <form action={action} className="flex flex-1 flex-col gap-3.5">
      {field("club", "Föreningens namn", defaults.club)}
      {field("contact", "Kontaktperson", defaults.contact)}
      {field("email", "E-post", defaults.email, "email")}
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Gäller i</span>
        <select name="days" defaultValue="14" className={input}>
          <option value="7">7 dagar</option>
          <option value="14">14 dagar</option>
          <option value="30">30 dagar</option>
        </select>
      </label>
      {defaults.request && (
        <>
          <input type="hidden" name="request" value={defaults.request} />
          <p className="text-sm text-muted">{defaults.requestLabel}</p>
        </>
      )}
      {state.status === "error" && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btnPrimary} mt-auto w-full`}>
        {pending ? "Skapar …" : "Skapa inbjudan"}
      </button>
    </form>
  );
}

export function AddAdminForm() {
  const [state, action, pending] = useActionState<AdminFormState, FormData>(addAdmin, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">E-post</span>
        <input name="email" type="email" required className={input} autoComplete="off" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Nivå</span>
        <select name="role" defaultValue="admin" className={input}>
          <option value="admin">Administratör</option>
          <option value="superadmin">Superadmin</option>
        </select>
      </label>
      {state.message && (
        <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-danger" : "text-primary-ink"}`}>
          {state.message}
        </p>
      )}
      {state.outcome && <InviteOutcomes outcomes={[state.outcome]} />}
      <button type="submit" disabled={pending} className={btnPrimary}>
        {pending ? "Lägger till …" : "Lägg till"}
      </button>
    </form>
  );
}

/** "Nytt lösenord" on a waiting club invitation; the new details open below the table row. */
export function RenewClubLogin({ id }: { id: string }) {
  const [state, action, pending] = useActionState<RenewClubLoginState>(renewClubInviteLogin.bind(null, id), {
    status: "idle",
  });
  if (state.outcome) {
    return (
      <div className="text-left">
        <InviteOutcomes outcomes={[state.outcome]} />
      </div>
    );
  }
  return (
    <form action={action}>
      <button type="submit" disabled={pending} className={btn}>
        {pending ? "Skapar …" : state.status === "error" ? "Gick inte" : "Nytt lösenord"}
      </button>
    </form>
  );
}
