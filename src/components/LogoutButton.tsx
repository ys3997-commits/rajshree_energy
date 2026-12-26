"use client";

import { signOutStaff } from "@/lib/actions/auth";
import { createClient } from "@/lib/supabase/client";

export function LogoutButton() {
  async function logout() {
    await signOutStaff();
    const supabase = createClient();
    await supabase.auth.signOut();
    const hub =
      process.env.NEXT_PUBLIC_HUB_URL || "https://rajshree-energy.vercel.app";
    window.location.assign(`${hub.replace(/\/$/, "")}/login`);
  }

  return (
    <button type="button" onClick={logout} className="btn btn-secondary">
      Log out
    </button>
  );
}
