import { NextResponse } from "next/server";
import { getHubAccess } from "@/lib/hub/access";

export async function GET() {
  const access = await getHubAccess();
  if (!access) {
    return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  }
  return NextResponse.json({
    name: access.session.name,
    taskeasy: access.taskeasy,
    books: access.books,
    documents: access.documents,
  });
}
