import { NextResponse } from "next/server";
import { signOutHub } from "@/lib/actions/hub-auth";

export async function POST() {
  await signOutHub();
  return NextResponse.json({ ok: true });
}
