"use client";

import { signOutHub } from "@/lib/actions/hub-auth";

export function HubLogoutButton() {
  async function logout() {
    try {
      sessionStorage.removeItem("access_token");
      sessionStorage.removeItem("refresh_token");
      sessionStorage.removeItem("user");
    } catch {
      // Task Easy session storage may be unavailable.
    }
    await signOutHub();
    window.location.assign("/login");
  }

  return (
    <button type="button" className="btn btn-secondary" onClick={() => void logout()}>
      Log out
    </button>
  );
}
