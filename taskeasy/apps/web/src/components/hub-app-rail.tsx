"use client";

import { useEffect, useState } from "react";
import { api, clearSession } from "@/lib/api";

type HubApps = {
  name: string;
  taskeasy: boolean;
  books: boolean;
  documents: boolean;
};

const APPS = [
  { key: "taskeasy" as const, label: "Task Easy", href: "/?app=taskeasy" },
  { key: "books" as const, label: "Yura Books", href: "/?app=books" },
  { key: "documents" as const, label: "Documents", href: "/?app=documents" },
];

export function HubAppRail() {
  const [apps, setApps] = useState<HubApps | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/hub-apps", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as HubApps;
      })
      .then((data) => {
        if (!cancelled && data) setApps(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  async function logout() {
    try {
      await api.logout();
    } catch {
      // Still clear the Hub session if Task Easy logout fails.
    }
    clearSession();
    try {
      await fetch("/api/hub-logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Login redirect still happens if the Hub logout request fails.
    }
    window.location.assign("/login");
  }

  const visible = APPS.filter((app) => (apps ? apps[app.key] : true));

  return (
    <aside className="hub-app-rail" aria-label="Rajshree apps">
      <div className="hub-app-rail-brand">
        <img src="/logo.png" alt="" width={28} height={28} />
        <div>
          <p className="hub-app-rail-title">
            Rajshree <span>Hub</span>
          </p>
          {apps?.name ? <p className="hub-app-rail-who">{apps.name}</p> : null}
        </div>
      </div>
      <nav className="hub-app-rail-nav">
        {visible.map((app) => (
          <a
            key={app.key}
            href={app.href}
            target="_top"
            className={
              app.key === "taskeasy"
                ? "hub-app-rail-tab is-active"
                : "hub-app-rail-tab"
            }
            aria-current={app.key === "taskeasy" ? "page" : undefined}
          >
            {app.label}
          </a>
        ))}
      </nav>
      <div className="hub-app-rail-logout">
        <button type="button" onClick={() => void logout()}>
          Log out
        </button>
      </div>
    </aside>
  );
}
