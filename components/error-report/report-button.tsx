"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import { ERROR_REPORT_BUCKET, MESSAGE_MAX, screenshotPath, trimErrors, type ClientError } from "@/lib/error-report";
import { ScreenshotEditor, type EditorCopy } from "./screenshot-editor";

export type ReportCopy = EditorCopy & {
  button: string;
  title: string;
  message: string;
  placeholder: string;
  takeShot: string;
  taking: string;
  retake: string;
  removeShot: string;
  shotAlt: string;
  shotFailed: string;
  found: string;
  foundOne: string;
  sentWith: string;
  send: string;
  sending: string;
  sent: string;
  empty: string;
  failed: string;
  limited: string;
  close: string;
  adminLink: string;
};

declare global {
  interface Window {
    __regiaErrors?: ClientError[];
  }
}

const readErrors = () => window.__regiaErrors ?? [];
const noErrors: ClientError[] = [];
const subscribe = (fn: () => void) => {
  window.addEventListener("regia-error", fn);
  return () => window.removeEventListener("regia-error", fn);
};

/** Sent by a button elsewhere (the phone's menu) to open Felanmälan. */
export const OPEN_REPORT_EVENT = "regia-open-report";

const action =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-ink disabled:opacity-50";

/**
 * Felanmälan (TJ, 2026-12-29): a small, faintly red button beside the Regia
 * logo while Regia is a demo. It opens a form for what went wrong, carries
 * the errors the page met, and can add a screenshot of the page that the
 * person crops and draws on. Reports reach only Regia's administrators.
 */
export function ReportButton({
  clubId = null,
  adminHref,
  copy,
  className = "",
  listen = false,
}: {
  clubId?: string | null;
  /** Opens when another button sends OPEN_REPORT_EVENT (the phone's menu). */
  listen?: boolean;
  /** For Regia's administrators: where the reports are read. */
  adminHref?: string;
  copy: ReportCopy;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [editing, setEditing] = useState<HTMLCanvasElement | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept out of the way while the screenshot is taken and edited.
  const hidden = useRef(false);
  const errors = useSyncExternalStore(subscribe, readErrors, () => noErrors);
  const count = errors.length;

  const show = useCallback(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    if (open) show();
    else if (dialog.current?.open) dialog.current.close();
  }, [open, show]);
  // A modal left open would lock the next page (see ConfirmDialog).
  useEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);
  useEffect(() => () => {
    if (shot) URL.revokeObjectURL(shot.url);
  }, [shot]);

  const reset = () => {
    setMessage("");
    setShot(null);
    setError(null);
    setSent(false);
  };
  const openForm = () => {
    reset();
    setOpen(true);
  };
  // The phone's menu has its own Felanmälan button, which asks this one to open.
  useEffect(() => {
    if (!listen) return;
    const onAsk = () => {
      setMessage("");
      setShot(null);
      setError(null);
      setSent(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_REPORT_EVENT, onAsk);
    return () => window.removeEventListener(OPEN_REPORT_EVENT, onAsk);
  }, [listen]);

  async function capture() {
    setError(null);
    setCapturing(true);
    hidden.current = true;
    dialog.current?.close();
    // Let the dialog leave the screen before the page is copied.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const { domToCanvas } = await import("modern-screenshot");
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const body = document.body;
      const page = await domToCanvas(body, {
        scale,
        backgroundColor: getComputedStyle(body).backgroundColor || getComputedStyle(document.documentElement).backgroundColor,
        filter: (node) => !(node instanceof Element && node.hasAttribute("data-report-ignore")),
        timeout: 8000,
      });
      // Only what was on the screen: the page is copied whole, from its top.
      const view = document.createElement("canvas");
      view.width = Math.round(window.innerWidth * scale);
      view.height = Math.round(window.innerHeight * scale);
      const ctx = view.getContext("2d")!;
      ctx.fillStyle = getComputedStyle(body).backgroundColor || "#fff";
      ctx.fillRect(0, 0, view.width, view.height);
      const top = body.getBoundingClientRect().top;
      const left = body.getBoundingClientRect().left;
      ctx.drawImage(page, left * scale, top * scale);
      setEditing(view);
    } catch {
      setError(copy.shotFailed);
      hidden.current = false;
      show();
    } finally {
      setCapturing(false);
    }
  }

  const editorDone = (blob: Blob) => {
    setShot({ blob, url: URL.createObjectURL(blob) });
    setEditing(null);
    hidden.current = false;
    show();
  };
  const editorCancel = useCallback(() => {
    setEditing(null);
    hidden.current = false;
    show();
  }, [show]);

  async function send() {
    if (!message.trim() && !shot && !errors.length) return setError(copy.empty);
    setError(null);
    setSending(true);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("signed out");
      let path: string | null = null;
      if (shot) {
        path = screenshotPath(data.user.id, crypto.randomUUID());
        const { error: upload } = await supabase.storage.from(ERROR_REPORT_BUCKET).upload(path, shot.blob, { contentType: "image/jpeg" });
        if (upload) throw upload;
      }
      const { error: rpc } = await supabase.rpc("submit_error_report", {
        p_page: `${location.pathname}${location.search}`,
        p_message: message.trim().slice(0, MESSAGE_MAX),
        p_club_id: clubId,
        p_screenshot_path: path,
        p_client_errors: trimErrors(errors),
        p_user_agent: navigator.userAgent.slice(0, 400),
        p_viewport: `${window.innerWidth}×${window.innerHeight}`,
      });
      if (rpc) throw rpc;
      // What was reported is reported: the button's dot goes out.
      window.__regiaErrors = [];
      window.dispatchEvent(new Event("regia-error"));
      setSent(true);
    } catch (e) {
      setError(e instanceof Error && /rate_limited/.test(e.message) ? copy.limited : copy.failed);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {/* 44 px to press, a 32 px circle to see: discreet, but easy to hit on a phone. */}
      <button
        ref={opener}
        type="button"
        onClick={openForm}
        aria-label={count ? `${copy.button}, ${count === 1 ? copy.foundOne : copy.found.replace("{count}", String(count))}` : copy.button}
        title={copy.button}
        data-testid="report-button"
        data-report-ignore
        className={`group/report grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-danger ${className}`}
      >
        <span className="relative grid size-8 place-items-center rounded-full bg-danger/10 text-danger/80 ring-1 ring-danger/20 transition-colors group-hover/report:bg-danger/15 group-hover/report:text-danger">
          <svg viewBox="0 0 24 24" className="size-[1.05rem]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
          </svg>
          {count > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-danger ring-2 ring-background" />}
        </span>
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        data-report-ignore
        data-testid="report-dialog"
        onClose={() => {
          if (hidden.current) return;
          setOpen(false);
          opener.current?.focus();
        }}
        className="m-auto w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/40"
      >
        {open && (
          <div className="flex flex-col gap-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id={titleId} className="flex items-center gap-2 text-lg font-semibold">
                <span className="grid size-7 place-items-center rounded-full bg-danger/10 text-danger" aria-hidden>
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
                  </svg>
                </span>
                {copy.title}
              </h2>
              <button
                type="button"
                aria-label={copy.close}
                onClick={() => setOpen(false)}
                className="grid size-10 place-items-center rounded-full hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary-ink"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            {sent ? (
              <div className="flex flex-col gap-4" role="status" data-testid="report-sent">
                <p>{copy.sent}</p>
                <div className="flex justify-end">
                  <button type="button" onClick={() => setOpen(false)} className={`${action} bg-primary text-on-primary`}>
                    {copy.close}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium">{copy.message}</span>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={MESSAGE_MAX}
                    rows={4}
                    placeholder={copy.placeholder}
                    className="resize-y rounded-lg border border-border bg-surface px-3 py-2 focus-visible:outline-2 focus-visible:outline-primary-ink"
                    data-testid="report-message"
                  />
                </label>

                {shot ? (
                  <div className="flex items-start gap-3">
                    <a href={shot.url} target="_blank" rel="noreferrer" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a picture made in the browser */}
                      <img src={shot.url} alt={copy.shotAlt} className="h-24 max-w-40 rounded-lg border border-border object-cover" data-testid="report-shot" />
                    </a>
                    <div className="flex flex-col items-start">
                      <button type="button" onClick={capture} className="min-h-10 text-sm font-medium text-primary-ink hover:underline">
                        {copy.retake}
                      </button>
                      <button type="button" onClick={() => setShot(null)} className="min-h-10 text-sm font-medium text-danger hover:underline">
                        {copy.removeShot}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={capture}
                    disabled={capturing}
                    className={`${action} border border-dashed border-border hover:bg-surface-muted`}
                    data-testid="report-take-shot"
                  >
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                      <circle cx="12" cy="13" r="3.5" />
                    </svg>
                    {capturing ? copy.taking : copy.takeShot}
                  </button>
                )}

                {errors.length > 0 && (
                  <details className="rounded-lg bg-danger/5 px-3 py-2 text-sm" data-testid="report-errors">
                    <summary className="cursor-pointer font-medium text-danger">
                      {errors.length === 1 ? copy.foundOne : copy.found.replace("{count}", String(errors.length))}
                    </summary>
                    <ul className="mt-2 flex max-h-32 flex-col gap-1 overflow-y-auto font-mono text-xs text-muted">
                      {errors.map((e, i) => (
                        <li key={i} className="[overflow-wrap:anywhere]">
                          {e.message}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <p className="text-xs text-muted">{copy.sentWith}</p>
                {error && (
                  <p role="alert" className="text-sm text-danger">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {adminHref ? (
                    <Link href={adminHref} onClick={() => setOpen(false)} className="text-sm font-medium text-muted hover:underline">
                      {copy.adminLink}
                    </Link>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={send}
                    disabled={sending || capturing}
                    className={`${action} bg-danger font-semibold text-white hover:opacity-90`}
                    data-testid="report-send"
                  >
                    {sending ? copy.sending : copy.send}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </dialog>

      {capturing && (
        <div data-report-ignore role="status" className="fixed top-3 left-1/2 z-[200] -translate-x-1/2 rounded-full bg-neutral-900/90 px-4 py-2 text-sm text-white shadow-xl">
          {copy.taking}
        </div>
      )}
      {editing && <ScreenshotEditor image={editing} copy={copy} onDone={editorDone} onCancel={editorCancel} />}
    </>
  );
}
