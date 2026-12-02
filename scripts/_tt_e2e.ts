import { prisma } from "../src/lib/prisma";
import {
  recordLogin,
  recordLogout,
  resumeSession,
  touchPresence,
} from "../src/lib/auth/loginSessions";

async function main() {
  const staff = await prisma.staff.findFirst({
    where: { passwordHash: { not: null } },
    select: { id: true, name: true },
  });
  if (!staff) throw new Error("no staff with a login");
  const before = await prisma.loginSession.count({ where: { staffId: staff.id } });
  const latest = () =>
    prisma.loginSession.findFirstOrThrow({
      where: { staffId: staff.id },
      orderBy: { loggedInAt: "desc" },
    });

  try {
    await recordLogin(staff.id);
    let s = await latest();
    console.log("login recorded:", Boolean(s.loggedInAt), "lastSeen set:", Boolean(s.lastSeenAt));

    // Redirect right after login must not count as a close.
    await recordLogout(staff.id, { fromUnload: true });
    s = await latest();
    console.log("unload during login redirect ignored:", s.loggedOutAt === null);

    // Backdate the login so close detection is armed.
    await prisma.loginSession.update({
      where: { id: s.id },
      data: { loggedInAt: new Date(Date.now() - 120_000) },
    });

    await recordLogout(staff.id, { fromUnload: true, closedAt: new Date() });
    s = await latest();
    console.log("tab close stamps logout:", s.loggedOutAt !== null);

    await resumeSession(staff.id);
    s = await latest();
    console.log("reload resumes (clears soft close):", s.loggedOutAt === null);

    await touchPresence(staff.id);
    s = await latest();
    console.log("heartbeat updates lastSeen:", s.lastSeenAt!.getTime() > Date.now() - 15_000);

    await recordLogout(staff.id); // Log out button
    s = await latest();
    const stamped = s.loggedOutAt;
    console.log("logout button stamps logout:", stamped !== null);

    // Committed logout: make it old, then a resume must not undo it.
    await prisma.loginSession.update({
      where: { id: s.id },
      data: { loggedOutAt: new Date(Date.now() - 10 * 60_000) },
    });
    await resumeSession(staff.id);
    await touchPresence(staff.id);
    s = await latest();
    console.log("committed logout is permanent:", s.loggedOutAt !== null);
  } finally {
    // Remove only the session this script created.
    const created = await prisma.loginSession.findMany({
      where: { staffId: staff.id },
      orderBy: { loggedInAt: "desc" },
      take: 1,
    });
    const total = await prisma.loginSession.count({ where: { staffId: staff.id } });
    if (total === before + 1 && created[0]) {
      await prisma.loginSession.delete({ where: { id: created[0].id } });
    }
    const after = await prisma.loginSession.count({ where: { staffId: staff.id } });
    console.log("cleanup ok:", after === before);
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
