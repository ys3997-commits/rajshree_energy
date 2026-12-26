"use client";

import { BROWSER_SESSION_KEY } from "@/lib/auth/browserSession";

const script = `(function () {
  try {
    var path = location.pathname;
    if (path === "/login" || path.indexOf("/login/") === 0) return;
    if (path === "/sso" || path.indexOf("/sso/") === 0) return;
    if (path === "/sso/complete") return;
    if (path === "/api/end-browser-session") return;
    if (window.self !== window.top) {
      sessionStorage.setItem(${JSON.stringify(BROWSER_SESSION_KEY)}, "1");
      return;
    }
    if (sessionStorage.getItem(${JSON.stringify(BROWSER_SESSION_KEY)}) === "1") return;
    location.replace("/api/end-browser-session");
  } catch (e) {}
})();`;

/**
 * Runs before the page is used. A freshly opened tab has no tab session, so it signs out.
 * The browser executes the script while parsing the first HTML response. Client renders
 * keep it as plain text so React does not try to run a script tag again.
 */
export function EndSessionOnNewVisit() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: script }}
    />
  );
}
