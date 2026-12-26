import { cookies } from "next/headers";
import {
  expandStaffPageKeys,
  hasDocumentsAccess,
  hasYuraBooksAccess,
} from "@/lib/auth/pages";
import {
  HUB_SESSION_COOKIE,
  readHubSessionToken,
  type HubSession,
} from "@/lib/auth/hub-session";
import { usernameFromName } from "@/lib/auth/username";
import { prisma } from "@/lib/prisma";

export type HubAccess = {
  session: HubSession;
  books: boolean;
  documents: boolean;
  taskeasy: boolean;
  taskeasyUsername: string;
  taskeasyRole: "admin" | "staff";
};

function isAdminRole(role: string | null | undefined): boolean {
  return role?.trim().toLowerCase() === "admin";
}

function ownerTaskeasyUsername(): string {
  return process.env.TASKEASY_OWNER_USERNAME?.trim() || "prakash.surana";
}

export async function resolveHubAccess(
  session: HubSession,
): Promise<HubAccess | null> {
  if (session.kind === "owner") {
    return {
      session,
      books: true,
      documents: true,
      taskeasy: true,
      taskeasyUsername: ownerTaskeasyUsername(),
      taskeasyRole: "admin",
    };
  }

  if (!session.staffId) return null;
  const staff = await prisma.staff.findUnique({
    where: { id: session.staffId },
    select: {
      id: true,
      name: true,
      role: true,
      passwordHash: true,
      pageKeys: true,
    },
  });
  if (!staff?.passwordHash) return null;
  const admin = isAdminRole(staff.role);
  if (!admin && staff.pageKeys.length === 0) return null;
  const pageKeys = admin ? "all" : expandStaffPageKeys(staff.pageKeys);
  const username = usernameFromName(staff.name);
  return {
    session: { ...session, name: staff.name, username },
    books: hasYuraBooksAccess(pageKeys),
    documents: hasDocumentsAccess(pageKeys),
    taskeasy: true,
    taskeasyUsername: username,
    taskeasyRole: admin ? "admin" : "staff",
  };
}

export async function getHubAccess(): Promise<HubAccess | null> {
  const jar = await cookies();
  const session = readHubSessionToken(jar.get(HUB_SESSION_COOKIE)?.value);
  if (!session) return null;
  return resolveHubAccess(session);
}
