import { createHmac, timingSafeEqual } from "node:crypto";

export const OWNER_SESSION_COOKIE = "re_owner_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function secret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.SSO_SECRET ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "rajshree-dev-auth-secret"
  );
}

function sign(encoded: string): string {
  return createHmac("sha256", secret()).update(encoded).digest("base64url");
}

export async function createOwnerSessionToken(): Promise<string> {
  const payload = {
    kind: "owner",
    exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export async function readOwnerSessionToken(
  token: string | undefined | null,
): Promise<boolean> {
  if (!token) return false;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return false;
  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as { kind?: string; exp?: number };
    if (payload.kind !== "owner" || typeof payload.exp !== "number") return false;
    return payload.exp * 1000 >= Date.now();
  } catch {
    return false;
  }
}

export function ownerSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  };
}
