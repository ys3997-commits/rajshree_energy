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
import {
  HUB_SESSION_COOKIE,
  readHubSessionToken,
} from "@/lib/auth/hub-session";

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
  const isLogin = pathname.startsWith("/login");
  const hubSession = readHubSessionToken(
    request.cookies.get(HUB_SESSION_COOKIE)?.value,
  );
  const staffId = await readStaffIdFromToken(
    request.cookies.get(STAFF_SESSION_COOKIE)?.value,
  );
  const ownerCookie = await readOwnerSessionToken(
    request.cookies.get(OWNER_SESSION_COOKIE)?.value,
  );

  if (hubSession?.kind === "owner" || ownerCookie) {
    if (isLogin) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return nextWithPath(request, "1");
  }

  if (hubSession?.kind === "staff" || staffId) {
    if (isLogin) {
      return NextResponse.redirect(new URL("/", request.url));
    }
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

  if (!user && !isPublicPath(pathname)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (user && isLogin) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (user) return nextWithPath(request, "1");

  return supabaseResponse;
}
