"use client";

import { useActionState, useRef } from "react";
import { sendContactRequest, type ContactState } from "@/app/valkommen/actions";
import { CONTACT_LIMITS, type ContactField } from "@/lib/platform/contact";
import { trackSiteEvent } from "@/components/usage/usage-tracker";

export type ContactCopy = {
  name: string;
  email: string;
  club: string;
  clubHint: string;
  message: string;
  messageHint: string;
  send: string;
  sending: string;
  sent: string;
};

const input =
  "min-h-11 w-full rounded-lg border border-border bg-surface px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink";

/** "Kontakta oss" on the start page: who you are, your club and what you want. */
export function ContactForm({ copy }: { copy: ContactCopy }) {
  const [state, formAction, pending] = useActionState<ContactState, FormData>(sendContactRequest, {
    status: "idle",
  });
  // When the visitor started filling in (first focus); bots rarely focus fields.
  const startedAt = useRef<HTMLInputElement>(null);
  const markStart = () => {
    if (startedAt.current && !startedAt.current.value) {
      startedAt.current.value = String(Date.now());
      // Counted once: someone began writing to Regia (Från besök till förfrågan).
      trackSiteEvent("contact_open");
    }
  };

  if (state.status === "sent") {
    return (
      <p role="status" className="py-6 text-lg font-medium" data-testid="contact-sent">
        {copy.sent}
      </p>
    );
  }

  const err = (field: ContactField) => state.fieldErrors?.[field];
  const described = (field: ContactField, hint?: boolean) =>
    [hint && `contact-${field}-hint`, err(field) && `contact-${field}-error`].filter(Boolean).join(" ") || undefined;
  const fieldError = (field: ContactField) =>
    err(field) && (
      <p id={`contact-${field}-error`} className="text-sm text-danger">
        {err(field)}
      </p>
    );

  return (
    <form
      action={formAction}
      noValidate
      onFocusCapture={markStart}
      className="flex flex-col gap-4"
      data-testid="contact-form"
    >
      <input ref={startedAt} type="hidden" name="startedAt" defaultValue={state.startedAt ?? ""} />
      {/* Left empty by people; bots tend to fill it. */}
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label>
          Webbplats
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="contact-name" className="font-medium">
            {copy.name}
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={CONTACT_LIMITS.name}
            defaultValue={state.values?.name}
            aria-invalid={!!err("name")}
            aria-describedby={described("name")}
            className={input}
          />
          {fieldError("name")}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="contact-email" className="font-medium">
            {copy.email}
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={CONTACT_LIMITS.email}
            defaultValue={state.values?.email}
            aria-invalid={!!err("email")}
            aria-describedby={described("email")}
            className={input}
          />
          {fieldError("email")}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="contact-club" className="font-medium">
          {copy.club}
        </label>
        <input
          id="contact-club"
          name="club"
          type="text"
          autoComplete="organization"
          required
          maxLength={CONTACT_LIMITS.club}
          defaultValue={state.values?.club}
          aria-invalid={!!err("club")}
          aria-describedby={described("club", true)}
          className={input}
        />
        <p id="contact-club-hint" className="text-sm text-muted">
          {copy.clubHint}
        </p>
        {fieldError("club")}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="contact-message" className="font-medium">
          {copy.message}
        </label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={5}
          maxLength={CONTACT_LIMITS.message}
          defaultValue={state.values?.message}
          aria-invalid={!!err("message")}
          aria-describedby={described("message", true)}
          className={`${input} py-2`}
        />
        <p id="contact-message-hint" className="text-sm text-muted">
          {copy.messageHint}
        </p>
        {fieldError("message")}
      </div>

      {state.status === "error" && state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-12 items-center self-start rounded-lg bg-primary px-5 font-semibold text-on-primary hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink"
      >
        {pending ? copy.sending : copy.send}
      </button>
    </form>
  );
}
