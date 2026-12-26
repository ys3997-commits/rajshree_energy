import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_USER_HEADER,
  STAFF_SESSION_COOKIE,
  readStaffIdFromToken,
} from "@/lib/auth/staff-session";
import {
  OWNER_SESSION_COOKIE,
  readOwnerSessionToken,
} from "@/lib/auth/owner-session";
import { hubBaseUrl, hubLoginUrl } from "@/lib/auth/sso";

function nextWithPath(request: NextRequest, authUser?: "0" | "1") {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  if (authUser) requestHeaders.set(AUTH_USER_HEADER, authUser);
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

function isPublicPath(pathname: string) {
  return (
    pathname.startsWith("/login") ||
    pathname.startsWith("/sso") ||
    pathname.startsWith("/api/end-browser-session")
  );
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (
    pathname === "/documents" ||
    pathname.startsWith("/documents/") ||
    pathname.startsWith("/api/member-documents/")
  ) {
    return NextResponse.redirect(`${hubBaseUrl()}/launch/documents`);
  }

  const isLogin = pathname.startsWith("/login");
  const isSso = pathname.startsWith("/sso");
  const staffId = await readStaffIdFromToken(
    request.cookies.get(STAFF_SESSION_COOKIE)?.value,
  );
  const ownerCookie = await readOwnerSessionToken(
    request.cookies.get(OWNER_SESSION_COOKIE)?.value,
  );

  if (ownerCookie && !isLogin) {
    return nextWithPath(request, "1");
  }

  // Staff login is a local signed cookie. Skip the Supabase round trip.
  // Do not rewrite cookies here — that was turning them into session cookies.
  if (staffId && !isLogin) {
    return nextWithPath(request, "0");
  }

  let supabaseResponse = nextWithPath(request);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = nextWithPath(request);
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const signedIn = Boolean(user || staffId || ownerCookie);

  if (!signedIn && !isPublicPath(pathname)) {
    return NextResponse.redirect(hubLoginUrl());
  }

  if (isLogin) {
    if (user || ownerCookie) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.redirect(hubLoginUrl());
  }

  if ((user || ownerCookie) && isSso) {
    return supabaseResponse;
  }

  if (user && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export { hubBaseUrl };
