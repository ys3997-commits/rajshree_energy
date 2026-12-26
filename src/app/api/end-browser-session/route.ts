import { STAFF_SESSION_COOKIE, staffSessionCookieOptions } from "@/lib/auth/staff-session";
import { OWNER_SESSION_COOKIE, ownerSessionCookieOptions } from "@/lib/auth/owner-session";
import { hubLoginUrl } from "@/lib/auth/sso";
import { NextResponse, type NextRequest } from "next/server";

/** Clears the saved login and sends the browser to the hub sign-in page. */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(hubLoginUrl());
  response.cookies.set(STAFF_SESSION_COOKIE, "", {
    ...staffSessionCookieOptions(),
    maxAge: 0,
  });
  response.cookies.set(OWNER_SESSION_COOKIE, "", {
    ...ownerSessionCookieOptions(),
    maxAge: 0,
  });
  for (const cookie of request.cookies.getAll()) {
    if (!cookie.name.startsWith("sb-")) continue;
    response.cookies.set(cookie.name, "", { path: "/", maxAge: 0 });
  }
  return response;
}
