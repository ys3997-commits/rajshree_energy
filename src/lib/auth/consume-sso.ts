import { prisma } from "@/lib/prisma";
import { readSsoTicket, type SsoApp, type SsoPayload } from "@/lib/auth/sso";

export async function consumeSsoTicket(
  ticket: string | null | undefined,
  audience: SsoApp,
): Promise<SsoPayload | null> {
  const payload = readSsoTicket(ticket, audience);
  if (!payload) return null;
  try {
    await prisma.ssoTicketUse.create({ data: { jti: payload.jti } });
  } catch {
    return null;
  }
  return payload;
}
