import { headers } from "next/headers";
import { HubLogoutButton } from "@/components/HubLogoutButton";
import { getHubAccess } from "@/lib/hub/access";

const APPS = [
  { key: "taskeasy" as const, label: "Task Easy", href: "/?app=taskeasy" },
  { key: "books" as const, label: "Yura Books", href: "/?app=books" },
  { key: "documents" as const, label: "Documents", href: "/?app=documents" },
];

function activeApp(pathname: string) {
  if (pathname === "/documents" || pathname.startsWith("/documents/")) {
    return "documents";
  }
  if (pathname === "/taskeasy" || pathname.startsWith("/taskeasy/")) {
    return "taskeasy";
  }
  return "books";
}

export async function HubAppRail() {
  const access = await getHubAccess();
  if (!access) return null;

  const pathname = (await headers()).get("x-pathname") || "";
  const current = activeApp(pathname);
  const apps = APPS.filter((app) => access[app.key]);

  return (
    <aside className="hub-app-rail" aria-label="Rajshree apps">
      <div className="hub-app-rail-brand">
        <img src="/logo.png" alt="" width={28} height={28} />
        <div>
          <p className="hub-app-rail-title">
            Rajshree <span>Hub</span>
          </p>
          <p className="hub-app-rail-who">{access.session.name}</p>
        </div>
      </div>
      <nav className="hub-app-rail-nav">
        {apps.map((app) => (
          <a
            key={app.key}
            href={app.href}
            target="_top"
            className={
              current === app.key
                ? "hub-app-rail-tab is-active"
                : "hub-app-rail-tab"
            }
            aria-current={current === app.key ? "page" : undefined}
          >
            {app.label}
          </a>
        ))}
      </nav>
      <div className="hub-app-rail-logout">
        <HubLogoutButton />
      </div>
    </aside>
  );
}
