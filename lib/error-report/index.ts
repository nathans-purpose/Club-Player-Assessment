// Felanmälan (TJ, 2026-12-29): reports go to Regia's own administrators
// (public.platform_admins), with an optional screenshot in the private bucket
// error-reports under <user_id>/<uuid>.jpg.

export const ERROR_REPORT_BUCKET = "error-reports";
/** The bucket's limit; screenshots are JPEGs at most 2000 px wide, far below it. */
export const SCREENSHOT_MAX_BYTES = 5 * 1024 * 1024;
export const MESSAGE_MAX = 2000;
/** How many of the errors the browser caught are kept and sent. */
export const MAX_CLIENT_ERRORS = 20;

export type ClientError = { message: string; at: string };

export function screenshotPath(userId: string, id: string): string {
  return `${userId}/${id}.jpg`;
}

/** Keeps the latest errors, each cut to a readable length, for the report. */
export function trimErrors(errors: unknown): ClientError[] {
  if (!Array.isArray(errors)) return [];
  return errors
    .filter((e): e is ClientError => typeof e?.message === "string" && typeof e?.at === "string")
    .slice(-MAX_CLIENT_ERRORS)
    .map((e) => ({ message: e.message.slice(0, 500), at: e.at.slice(0, 40) }));
}

/**
 * Runs first in <head>: notes the errors the page meets (script errors,
 * failed promises, console.error) in window.__regiaErrors (a new array each
 * time, so React sees the change), so a report can
 * carry them even when they happened before the button loaded. Tells the
 * button through the "regia-error" event.
 */
export const ERROR_CAPTURE_SCRIPT = `(function(){try{
window.__regiaErrors=window.__regiaErrors||[];
function add(m){try{m=String(m||'').slice(0,500);if(!m)return;window.__regiaErrors=window.__regiaErrors.concat([{message:m,at:new Date().toISOString()}]).slice(-${MAX_CLIENT_ERRORS});setTimeout(function(){window.dispatchEvent(new Event('regia-error'))},0);}catch(e){}}
window.addEventListener('error',function(e){if(e&&e.message)add(e.message+(e.filename?' ('+e.filename.split('/').pop()+':'+e.lineno+')':''));});
window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;add('Promise: '+(r&&r.message?r.message:r));});
var ce=console.error;console.error=function(){try{add(Array.prototype.map.call(arguments,function(a){return a&&a.message?a.message:typeof a==='string'?a:(function(){try{return JSON.stringify(a)}catch(_){return String(a)}})()}).join(' '));}catch(e){}return ce.apply(console,arguments);};
}catch(e){}})();`;
