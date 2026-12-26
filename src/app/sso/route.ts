import { NextResponse, type NextRequest } from "next/server";
import { consumeSsoTicket } from "@/lib/auth/consume-sso";
import { hubLoginUrl, readSsoTicket, type SsoPayload } from "@/lib/auth/sso";
import { recordLogin } from "@/lib/auth/loginSessions";
import { firstAllowedPath } from "@/lib/auth/pages";
import { prisma } from "@/lib/prisma";
import {
  STAFF_SESSION_COOKIE,
  createStaffSessionToken,
  readStaffIdFromToken,
  staffSessionCookieOptions,
} from "@/lib/auth/staff-session";
import {
  OWNER_SESSION_COOKIE,
  createOwnerSessionToken,
  ownerSessionCookieOptions,
  readOwnerSessionToken,
} from "@/lib/auth/owner-session";
import { asSessionCookie } from "@/lib/auth/browserSession";

export async function GET(request: NextRequest) {
  const ticket = request.nextUrl.searchParams.get("ticket");

  const preview = readSsoTicket(ticket, "books");
  if (preview && (await alreadySignedInAs(request, preview))) {
    return NextResponse.redirect(await completeUrl(request, preview));
  }

  const payload = await consumeSsoTicket(ticket, "books");
  if (!payload) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const response = NextResponse.redirect(await completeUrl(request, payload));

  if (payload.kind === "owner") {
    const token = await createOwnerSessionToken();
    response.cookies.set(
      OWNER_SESSION_COOKIE,
      token,
      asSessionCookie(ownerSessionCookieOptions()),
    );
  } else if (payload.staffId) {
    const token = await createStaffSessionToken(payload.staffId);
    response.cookies.set(
      STAFF_SESSION_COOKIE,
      token,
      asSessionCookie(staffSessionCookieOptions()),
    );
    await recordLogin(payload.staffId);
  } else {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

// Only reuse a session that belongs to exactly the person on the ticket, so a
// different Hub user on the same browser always gets a fresh sign-in.
async function alreadySignedInAs(
  request: NextRequest,
  payload: SsoPayload,
): Promise<boolean> {
  const ownerOk = await readOwnerSessionToken(
    request.cookies.get(OWNER_SESSION_COOKIE)?.value,
  );
  const staffId = await readStaffIdFromToken(
    request.cookies.get(STAFF_SESSION_COOKIE)?.value,
  );
  if (payload.kind === "owner") return ownerOk && !staffId;
  return !ownerOk && !!payload.staffId && staffId === payload.staffId;
}

async function completeUrl(request: NextRequest, payload: SsoPayload): Promise<URL> {
  const dest =
    payload.kind === "owner" ? "/" : await staffLanding(payload.staffId);
  const complete = new URL("/sso/complete", request.url);
  complete.searchParams.set("next", dest);
  return complete;
}

async function staffLanding(staffId: string | null): Promise<string> {
  if (!staffId) return "/";
  const staff = await prisma.staff.findUnique({
    where: { id: staffId },
    select: { pageKeys: true, role: true },
  });
  if (!staff) return "/";
  if (staff.role?.trim().toLowerCase() === "admin") return "/";
  const href = firstAllowedPath(staff.pageKeys);
  return href.startsWith("/documents") ? "/" : href;
}
