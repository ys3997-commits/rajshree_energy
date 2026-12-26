import { NextResponse } from "next/server";
import { getHubAccess } from "@/lib/hub/access";

function taskEasyApiOrigin() {
  const bound = process.env.TASKEASY_API_URL?.replace(/\/$/, "");
  if (bound) return bound;

  const configured = process.env.TASKEASY_API_ORIGIN?.replace(/\/$/, "");
  if (configured) return configured;

  if (process.env.NODE_ENV === "development") return "http://127.0.0.1:4000";

  const vercelHost = process.env.VERCEL_URL?.replace(/\/$/, "");
  if (vercelHost) return `https://${vercelHost}/taskeasy-api`;

  return "";
}

export async function POST() {
  const access = await getHubAccess();
  if (!access?.taskeasy) {
    return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  }

  const apiOrigin = taskEasyApiOrigin();
  const secret = process.env.SSO_SECRET?.trim();
  if (!apiOrigin || !secret) {
    return NextResponse.json(
      { error: "Task Easy is not configured" },
      { status: 500 },
    );
  }

  const response = await fetch(`${apiOrigin}/auth/from-hub`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify({
      kind: access.session.kind,
      staffId: access.session.staffId,
      username: access.taskeasyUsername,
      name: access.session.name,
      role: access.taskeasyRole,
    }),
  });
  const data = await response.json().catch(() => ({}));
  return NextResponse.json(data, { status: response.status });
}
