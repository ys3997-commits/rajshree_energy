import { createHmac, randomBytes } from "node:crypto";

export type SsoApp = "books" | "documents" | "taskeasy";

type SsoPayload = {
  v: 1;
  jti: string;
  aud: SsoApp;
  kind: "owner" | "staff";
  staffId: string | null;
  username: string;
  name: string;
  role?: "admin" | "staff";
  exp: number;
};

const TICKET_TTL_SECONDS = 60;

function secret(): string {
  const value = process.env.SSO_SECRET?.trim();
  if (!value) throw new Error("SSO_SECRET is not set");
  return value;
}

function sign(encoded: string): string {
  return createHmac("sha256", secret()).update(encoded).digest("base64url");
}

export function isSsoApp(value: string): value is SsoApp {
  return value === "books" || value === "documents" || value === "taskeasy";
}

export function createSsoTicket(
  input: Omit<SsoPayload, "v" | "jti" | "exp">,
): string {
  const payload: SsoPayload = {
    v: 1,
    jti: randomBytes(16).toString("hex"),
    aud: input.aud,
    kind: input.kind,
    staffId: input.staffId,
    username: input.username,
    name: input.name,
    role: input.role === "admin" ? "admin" : "staff",
    exp: Math.floor(Date.now() / 1000) + TICKET_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}
