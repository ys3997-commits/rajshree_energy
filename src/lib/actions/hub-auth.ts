"use server";

import { cookies } from "next/headers";
import { writeOwnerSession, writeStaffSession } from "@/lib/auth/access";
import {
  HUB_SESSION_COOKIE,
  createHubSessionToken,
  hubSessionCookieOptions,
} from "@/lib/auth/hub-session";
import { verifyPassword } from "@/lib/auth/password";
import { usernameFromName } from "@/lib/auth/username";
import { recordLogin } from "@/lib/auth/loginSessions";
import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

export async function signInToHub(username: string, password: string) {
  const login = username.trim();
  const secret = password.trim();
  if (!login || !secret) return { ok: false as const };

  const jar = await cookies();

  if (login.includes("@")) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: login,
      password: secret,
    });
    if (error) return { ok: false as const };
    const token = createHubSessionToken({
      kind: "owner",
      staffId: null,
      username: login.toLowerCase(),
      name: "Owner",
    });
    jar.set(
      HUB_SESSION_COOKIE,
      token,
      hubSessionCookieOptions(),
    );
    await writeOwnerSession();
    return { ok: true as const };
  }

  const staffLogin = usernameFromName(login);
  if (!staffLogin.includes(".")) return { ok: false as const };

  const staff = await prisma.staff.findMany({
    where: { passwordHash: { not: null } },
    select: {
      id: true,
      name: true,
      passwordHash: true,
      pageKeys: true,
      role: true,
    },
  });

  for (const row of staff) {
    if (usernameFromName(row.name) !== staffLogin) continue;
    if (!row.passwordHash) continue;
    if (!(await verifyPassword(secret, row.passwordHash))) continue;
    const admin = row.role?.trim().toLowerCase() === "admin";
    if (!admin && row.pageKeys.length === 0) {
      return { ok: false as const, reason: "no-pages" as const };
    }
    const token = createHubSessionToken({
      kind: "staff",
      staffId: row.id,
      username: staffLogin,
      name: row.name,
    });
    jar.set(
      HUB_SESSION_COOKIE,
      token,
      hubSessionCookieOptions(),
    );
    await writeStaffSession(row.id);
    await recordLogin(row.id);
    return { ok: true as const };
  }

  return { ok: false as const };
}

export async function signOutHub() {
  const jar = await cookies();
  jar.set(HUB_SESSION_COOKIE, "", {
    ...hubSessionCookieOptions(),
    maxAge: 0,
  });
  const { clearStaffSession } = await import("@/lib/auth/access");
  await clearStaffSession();
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Owner cookies may already be gone.
  }
}
