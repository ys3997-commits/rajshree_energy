import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import {
  recordLogout,
  resumeSession,
  touchPresence,
} from "@/lib/auth/loginSessions";
import {
  STAFF_SESSION_COOKIE,
  readStaffIdFromToken,
} from "@/lib/auth/staff-session";

export const dynamic = "force-dynamic";

type PresenceEvent = "ping" | "resume" | "end";

function parseEvent(raw: string): { event: PresenceEvent; closedAt?: Date } | null {
  try {
    const body = JSON.parse(raw) as { event?: unknown; closedAt?: unknown };
    if (body.event !== "ping" && body.event !== "resume" && body.event !== "end") {
      return null;
    }
    const closedAt =
      typeof body.closedAt === "string" ? new Date(body.closedAt) : undefined;
    return { event: body.event, closedAt };
  } catch {
    return null;
  }
}

/**
 * Time Tracking presence for staff logins.
 * ping   – heartbeat while the app is open
 * resume – the page reloaded, so undo the close that just fired
 * end    – the tab or window is closing (sent with sendBeacon)
 * Owner logins are not tracked, so they get a quiet 204.
 */
export async function POST(request: NextRequest) {
  const staffId = await readStaffIdFromToken(
    (await cookies()).get(STAFF_SESSION_COOKIE)?.value,
  );
  if (!staffId) return new NextResponse(null, { status: 204 });

  const parsed = parseEvent(await request.text());
  if (!parsed) return new NextResponse(null, { status: 400 });

  if (parsed.event === "ping") await touchPresence(staffId);
  else if (parsed.event === "resume") await resumeSession(staffId);
  else {
    await recordLogout(staffId, {
      fromUnload: true,
      closedAt: parsed.closedAt,
    });
  }
  return new NextResponse(null, { status: 204 });
}
