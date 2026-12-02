import { prisma } from "@/lib/prisma";

/** Ignore unload during the login → app redirect only. */
const UNLOAD_LOGIN_GRACE_MS = 12_000;
/**
 * Refresh / HMR remounts fire a session end, then resume within seconds.
 * Only those soft unloads may clear Log Out. Real closes stay.
 */
const SOFT_UNLOAD_RESUME_MS = 45_000;

async function latestSession(staffId: string) {
  return prisma.loginSession.findFirst({
    where: { staffId },
    orderBy: { loggedInAt: "desc" },
    select: { id: true, loggedInAt: true, loggedOutAt: true },
  });
}

function isSoftUnload(loggedOutAt: Date | null): boolean {
  if (!loggedOutAt) return true;
  return Date.now() - loggedOutAt.getTime() < SOFT_UNLOAD_RESUME_MS;
}

/** Pick the Log Out moment: the close time if sane, else now. */
function pickLogoutAt(loginAt: Date, closedAt: Date | undefined, now: Date) {
  let at = closedAt && !Number.isNaN(closedAt.getTime()) ? closedAt : now;
  if (at.getTime() < loginAt.getTime()) at = now;
  if (at.getTime() > now.getTime() + 120_000) at = now;
  return at;
}

/** Never let a tracking problem block sign-in or sign-out. */
async function safely(label: string, work: () => Promise<void>) {
  try {
    await work();
  } catch (error) {
    console.error(`Time tracking: ${label} failed`, error);
  }
}

export async function recordLogin(staffId: string): Promise<void> {
  await safely("record login", async () => {
    await prisma.loginSession.create({
      data: { staffId, lastSeenAt: new Date() },
    });
  });
}

/**
 * Stamp Log Out on the latest session. The unload path skips only the
 * immediate post-login redirect.
 */
export async function recordLogout(
  staffId: string,
  options: { fromUnload?: boolean; closedAt?: Date } = {},
): Promise<void> {
  await safely("record logout", async () => {
    const session = await latestSession(staffId);
    if (!session) return;

    // A committed Log Out stays. A soft unload may be re-stamped.
    if (session.loggedOutAt && !isSoftUnload(session.loggedOutAt)) return;

    const now = new Date();
    if (
      options.fromUnload &&
      now.getTime() - session.loggedInAt.getTime() < UNLOAD_LOGIN_GRACE_MS
    ) {
      return;
    }

    const at = pickLogoutAt(session.loggedInAt, options.closedAt, now);
    await prisma.loginSession.update({
      where: { id: session.id },
      data: { loggedOutAt: at, lastSeenAt: at },
    });
  });
}

/** Undo a soft unload (refresh / fast refresh) only. */
export async function resumeSession(staffId: string): Promise<void> {
  await safely("resume session", async () => {
    const session = await latestSession(staffId);
    if (!session) return;
    if (session.loggedOutAt && !isSoftUnload(session.loggedOutAt)) return;
    await prisma.loginSession.update({
      where: { id: session.id },
      data: { loggedOutAt: null, lastSeenAt: new Date() },
    });
  });
}

/** Heartbeat while the app is open. Does not clear a committed Log Out. */
export async function touchPresence(staffId: string): Promise<void> {
  await safely("touch presence", async () => {
    const session = await latestSession(staffId);
    if (!session) return;
    if (session.loggedOutAt) {
      if (isSoftUnload(session.loggedOutAt)) await resumeSession(staffId);
      return;
    }
    await prisma.loginSession.update({
      where: { id: session.id },
      data: { lastSeenAt: new Date() },
    });
  });
}
