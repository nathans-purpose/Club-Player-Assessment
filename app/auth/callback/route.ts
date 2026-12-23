import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { namePath, needsName } from "@/lib/profile";
import { safeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

// Landing point for the magic link and Google sign-in. Supports both the PKCE
// `code` flow and `token_hash` links (custom email templates).
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  if (!ok) {
    return NextResponse.redirect(new URL("/logga-in?fel=lank", origin));
  }
  // New accounts (and older ones without a name) choose what others see them as.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (userId && (await needsName(supabase, userId))) {
    return NextResponse.redirect(new URL(namePath(next), origin));
  }
  return NextResponse.redirect(new URL(next, origin));
}
