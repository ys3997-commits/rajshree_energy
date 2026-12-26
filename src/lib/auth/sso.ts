import { createHmac, timingSafeEqual } from "node:crypto";

export type SsoApp = "books" | "documents" | "taskeasy";

export type SsoPayload = {
  v: 1;
  jti: string;
  aud: SsoApp;
  kind: "owner" | "staff";
  staffId: string | null;
  username: string;
  name: string;
  exp: number;
};

function secret(): string {
  const value = process.env.SSO_SECRET?.trim();
  if (!value) throw new Error("SSO_SECRET is not set");
  return value;
}

function sign(encoded: string): string {
  return createHmac("sha256", secret()).update(encoded).digest("base64url");
}

export function readSsoTicket(
  token: string | null | undefined,
  audience: SsoApp,
): SsoPayload | null {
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
    ) as SsoPayload;
    if (payload.v !== 1 || payload.aud !== audience) return null;
    if (!payload.jti || !payload.username || !payload.name) return null;
    if (payload.kind !== "owner" && payload.kind !== "staff") return null;
    if (typeof payload.exp !== "number" || payload.exp * 1000 < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function hubBaseUrl(): string {
  return (
    process.env.HUB_URL ||
    process.env.NEXT_PUBLIC_HUB_URL ||
    "https://rajshree-energy.vercel.app"
  ).replace(/\/$/, "");
}

export function documentsBaseUrl(): string {
  return (
    process.env.DOCUMENTS_URL ||
    process.env.NEXT_PUBLIC_DOCUMENTS_URL ||
    "https://rajshree-documents.vercel.app"
  ).replace(/\/$/, "");
}

export function hubLoginUrl(): string {
  return `${hubBaseUrl()}/login`;
}
