"use client";

import { useMemo, useState } from "react";
import { HubLogoutButton } from "@/components/HubLogoutButton";

type AppKey = "taskeasy" | "books" | "documents";

const APPS: { key: AppKey; label: string; src: string }[] = [
  { key: "taskeasy", label: "Task Easy", src: "/taskeasy/dashboard" },
  { key: "books", label: "Yura Books", src: "/books" },
  { key: "documents", label: "Documents", src: "/documents" },
];

export function HubAppsShell({
  name,
  access,
  initialApp,
}: {
  name: string;
  access: Record<AppKey, boolean>;
  initialApp: AppKey;
}) {
  const apps = useMemo(
    () => APPS.filter((app) => access[app.key]),
    [access],
  );
  const start = apps.some((app) => app.key === initialApp)
    ? initialApp
    : (apps[0]?.key ?? "taskeasy");
  const [current, setCurrent] = useState<AppKey>(start);

  function selectApp(key: AppKey) {
    setCurrent(key);
    const next = key === "taskeasy" ? "/" : `/?app=${key}`;
    window.history.replaceState(null, "", next);
  }

  return (
    <div className="hub-frame hub-apps-shell">
      <aside className="hub-app-rail" aria-label="Rajshree apps">
        <div className="hub-app-rail-brand">
          <img src="/logo.png" alt="" width={28} height={28} />
          <div>
            <p className="hub-app-rail-title">
              Rajshree <span>Hub</span>
            </p>
            <p className="hub-app-rail-who">{name}</p>
          </div>
        </div>
        <nav className="hub-app-rail-nav">
          {apps.map((app) => (
            <button
              key={app.key}
              type="button"
              className={
                current === app.key
                  ? "hub-app-rail-tab is-active"
                  : "hub-app-rail-tab"
              }
              aria-current={current === app.key ? "page" : undefined}
              onClick={() => selectApp(app.key)}
            >
              {app.label}
            </button>
          ))}
        </nav>
        <div className="hub-app-rail-logout">
          <HubLogoutButton />
        </div>
      </aside>
      <div className="hub-frame-app hub-app-frames">
        {apps.map((app) => (
          <iframe
            key={app.key}
            title={app.label}
            src={app.src}
            className={
              current === app.key ? "hub-app-frame" : "hub-app-frame is-hidden"
            }
          />
        ))}
      </div>
    </div>
  );
}
