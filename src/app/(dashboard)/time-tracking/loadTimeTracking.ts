import { hasFullPower } from "@/lib/auth/fullPower";
import type { Access } from "@/lib/auth/types";
import type { SessionRow } from "@/lib/domain/timeTracking";
import { prisma } from "@/lib/prisma";

/** How far back the page loads sign-ins. */
const HISTORY_DAYS = 400;

export type TimeTrackingMember = { id: string; name: string };

export type TimeTrackingData = {
  /** Admins and the owner see every member. Everyone else sees only themselves. */
  canViewAll: boolean;
  /** Signed-in staff member, or null for the owner. */
  selfId: string | null;
  members: TimeTrackingMember[];
  sessions: SessionRow[];
};

function byName(a: TimeTrackingMember, b: TimeTrackingMember) {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

export async function loadTimeTracking(
  access: Exclude<Access, { kind: "none" }>,
): Promise<TimeTrackingData> {
  const canViewAll = hasFullPower(access);
  const selfId = access.kind === "staff" ? access.id : null;
  const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000);

  const staff = await prisma.staff.findMany({
    where: {
      passwordHash: { not: null },
      ...(canViewAll ? {} : { id: selfId ?? "" }),
    },
    select: { id: true, name: true },
  });
  const members = staff.map((row) => ({ id: row.id, name: row.name })).sort(byName);

  const rows = await prisma.loginSession.findMany({
    where: {
      loggedInAt: { gte: since },
      ...(canViewAll ? {} : { staffId: selfId ?? "" }),
    },
    orderBy: { loggedInAt: "asc" },
    select: {
      staffId: true,
      loggedInAt: true,
      loggedOutAt: true,
      lastSeenAt: true,
    },
  });

  return {
    canViewAll,
    selfId,
    members,
    sessions: rows.map((row) => ({
      staffId: row.staffId,
      loggedInAt: row.loggedInAt.toISOString(),
      loggedOutAt: row.loggedOutAt?.toISOString() ?? null,
      lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    })),
  };
}
