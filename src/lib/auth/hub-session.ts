import { createHmac, timingSafeEqual } from "node:crypto";

export const HUB_SESSION_COOKIE = "rh_hub_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type HubSession = {
  kind: "owner" | "staff";
  staffId: string | null;
  username: string;
  name: string;
  exp: number;
};

function secret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SSO_SECRET ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "rajshree-hub-dev-secret"
  );
}

function sign(encoded: string): string {
  return createHmac("sha256", secret()).update(encoded).digest("base64url");
}

export function createHubSessionToken(
  session: Omit<HubSession, "exp">,
): string {
  const payload: HubSession = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export function readHubSessionToken(
  token: string | undefined | null,
): HubSession | null {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;
  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as HubSession;
    if (!payload.username || !payload.name) return null;
    if (payload.kind !== "owner" && payload.kind !== "staff") return null;
    if (typeof payload.exp !== "number" || payload.exp * 1000 < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function hubSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}
