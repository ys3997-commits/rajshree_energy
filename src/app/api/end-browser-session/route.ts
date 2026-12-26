import {
  STAFF_SESSION_COOKIE,
  staffSessionCookieOptions,
} from "@/lib/auth/staff-session";
import {
  OWNER_SESSION_COOKIE,
  ownerSessionCookieOptions,
} from "@/lib/auth/owner-session";
import {
  HUB_SESSION_COOKIE,
  hubSessionCookieOptions,
} from "@/lib/auth/hub-session";
import { NextResponse, type NextRequest } from "next/server";

/** Clears the saved login and sends the browser to the Hub sign-in page. */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login", request.url));
  response.cookies.set(HUB_SESSION_COOKIE, "", {
    ...hubSessionCookieOptions(),
    maxAge: 0,
  });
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
