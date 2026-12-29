import { createClient } from "@/lib/supabase/server";
import { appPage, deviceOf, sitePage } from "@/lib/usage/paths";

// Counting visitors and use of the app (TJ, 2026-12-29). No cookies and
// nothing stored in the browser: the website's visitors get a code made from
// the address and browser with a salt that changes every day (in the
// database), and the address itself is never kept. Inside the app the pages
// are counted per role and tab; the superadmin only ever sees totals.

const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|curl|wget|python|vercel/i;

type Body =
  | { kind: "view"; path: string; referrer?: string; width?: number }
  | { kind: "time"; id: string; scope: "site" | "app"; ms: number }
  | { kind: "event"; name: "contact_open" | "contact_sent" | "login_open" }
  | { kind: "info"; path: string; tip: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const ua = request.headers.get("user-agent") ?? "";
  if (!ua || BOTS.test(ua)) return Response.json({ id: null });
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return new Response(null, { status: 400 });
  }
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "";
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const signedIn = Boolean(claims?.claims?.sub);

  if (body.kind === "view" && typeof body.path === "string") {
    const device = deviceOf(ua, Number(body.width) || 0);
    const app = appPage(body.path);
    if (app && signedIn) {
      const { data } = await supabase.rpc("record_app_view", {
        p_club_id: app.clubId,
        p_section: app.section,
        p_page: app.page,
        p_device: device,
      });
      return Response.json({ id: data ?? null, scope: "app" });
    }
    const site = sitePage(body.path);
    // People already signed in are counted in the app, not as website visitors.
    if (site && !signedIn) {
      let referrer = "";
      try {
        const host = body.referrer ? new URL(body.referrer).hostname : "";
        referrer = host === new URL(request.url).hostname ? "" : host;
      } catch {
        referrer = "";
      }
      const { data } = await supabase.rpc("record_site_view", {
        p_ip: ip,
        p_ua: ua,
        p_path: site,
        p_referrer: referrer,
        p_device: device,
        p_country: request.headers.get("x-vercel-ip-country") ?? "",
      });
      return Response.json({ id: data ?? null, scope: "site" });
    }
    return Response.json({ id: null });
  }

  if (body.kind === "time" && typeof body.id === "string" && UUID.test(body.id)) {
    const ms = Math.round(Number(body.ms) || 0);
    await supabase.rpc(body.scope === "app" ? "record_app_duration" : "record_site_duration", { p_id: body.id, p_ms: ms });
    return new Response(null, { status: 204 });
  }

  if (body.kind === "event" && !signedIn) {
    await supabase.rpc("record_site_event", { p_ip: ip, p_ua: ua, p_name: body.name });
    return new Response(null, { status: 204 });
  }

  if (body.kind === "info" && signedIn && typeof body.tip === "string") {
    const app = typeof body.path === "string" ? appPage(body.path) : null;
    await supabase.rpc("record_info_open", { p_club_id: app?.clubId ?? null, p_tip: body.tip.slice(0, 80) });
    return new Response(null, { status: 204 });
  }

  return new Response(null, { status: 204 });
}
