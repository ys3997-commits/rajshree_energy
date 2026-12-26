import { NextResponse, type NextRequest } from "next/server";
import { getHubAccess } from "@/lib/hub/access";
import { isSsoApp } from "@/lib/hub/sso";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ app: string }> },
) {
  const { app } = await params;
  const access = await getHubAccess();
  if (!access) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!isSsoApp(app) || !access[app]) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (app === "books") {
    return NextResponse.redirect(new URL("/books", request.url));
  }
  if (app === "documents") {
    return NextResponse.redirect(new URL("/documents", request.url));
  }
  return NextResponse.redirect(new URL("/taskeasy/dashboard", request.url));
}
