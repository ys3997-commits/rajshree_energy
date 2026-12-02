"use client";

import { useEffect } from "react";

const PRESENCE_URL = "/api/session-presence";
const PRESENCE_INTERVAL_MS = 15_000;
/** Let the login redirect finish before arming close detection. */
const CLOSE_ARM_MS = 2_500;

function send(event: "ping" | "resume") {
  void fetch(PRESENCE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
    keepalive: true,
  }).catch(() => undefined);
}

function sendEnd() {
  const body = JSON.stringify({
    event: "end",
    closedAt: new Date().toISOString(),
  });
  if (!navigator.sendBeacon(PRESENCE_URL, new Blob([body], { type: "text/plain" }))) {
    void fetch(PRESENCE_URL, {
      method: "POST",
      body,
      keepalive: true,
    }).catch(() => undefined);
  }
}

/**
 * Keeps Time Tracking accurate for staff logins.
 * - Heartbeat while the app is open (covers a crash or power-off).
 * - Closing the tab or window stamps Log Out at that moment.
 * - A reload resumes the session, undoing the close that just fired.
 * The Log out button stamps Log Out on the server.
 */
export function SessionPresence() {
  useEffect(() => {
    let cancelled = false;
    let ended = false;

    send("resume");

    const beat = () => {
      if (cancelled || document.visibilityState === "hidden") return;
      send("ping");
    };
    const interval = window.setInterval(beat, PRESENCE_INTERVAL_MS);
    const firstBeat = window.setTimeout(beat, 1_500);

    const end = () => {
      if (cancelled || ended) return;
      ended = true;
      sendEnd();
    };
    const onPageHide = (event: PageTransitionEvent) => {
      if (event.persisted) return;
      end();
    };

    const arm = window.setTimeout(() => {
      if (cancelled) return;
      window.addEventListener("pagehide", onPageHide);
      window.addEventListener("beforeunload", end);
    }, CLOSE_ARM_MS);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.clearTimeout(firstBeat);
      window.clearTimeout(arm);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", end);
    };
  }, []);

  return null;
}
