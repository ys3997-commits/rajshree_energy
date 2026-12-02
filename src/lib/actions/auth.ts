"use server";

import { cookies } from "next/headers";
import { clearStaffSession, writeStaffSession } from "@/lib/auth/access";
import { recordLogin, recordLogout } from "@/lib/auth/loginSessions";
import { firstAllowedPath } from "@/lib/auth/pages";
import { verifyPassword } from "@/lib/auth/password";
import {
  STAFF_SESSION_COOKIE,
  readStaffIdFromToken,
} from "@/lib/auth/staff-session";
import { usernameFromName } from "@/lib/auth/username";
import { prisma } from "@/lib/prisma";

export async function signInWithStaffPassword(username: string, password: string) {
  const login = usernameFromName(username);
  const secret = password.trim();
  if (!login.includes(".") || !secret) return { ok: false as const };

  const staff = await prisma.staff.findMany({
    where: { passwordHash: { not: null } },
    select: { id: true, name: true, passwordHash: true, pageKeys: true },
  });

  for (const row of staff) {
    if (usernameFromName(row.name) !== login) continue;
    if (!row.passwordHash) continue;
    if (!(await verifyPassword(secret, row.passwordHash))) continue;
    if (row.pageKeys.length === 0) {
      return { ok: false as const, reason: "no-pages" as const };
    }
    await writeStaffSession(row.id);
    await recordLogin(row.id);
    return {
      ok: true as const,
      name: row.name,
      href: firstAllowedPath(row.pageKeys),
    };
  }

  return { ok: false as const };
}

export async function signOutStaff() {
  const staffId = await readStaffIdFromToken(
    (await cookies()).get(STAFF_SESSION_COOKIE)?.value,
  );
  if (staffId) await recordLogout(staffId);
  await clearStaffSession();
}
