"use client";

import { signOutHub } from "@/lib/actions/hub-auth";

export function LogoutButton() {
  async function logout() {
    await signOutHub();
    window.location.assign("/login");
  }

  return (
    <button type="button" onClick={logout} className="btn btn-secondary">
      Log out
    </button>
  );
}
