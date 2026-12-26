"use client";

import { useEffect, useRef, useState } from "react";
import { api, markLoginJustHappened, setCachedUser, setSession } from "@/lib/api";

function hubLoginUrl() {
  const hub = (process.env.NEXT_PUBLIC_HUB_URL || "").replace(/\/$/, "");
  return `${hub}/login`;
}

export default function SsoPage() {
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void api
      .fromHub()
      .then((result) => {
        markLoginJustHappened();
        setSession({
          access_token: result.access_token,
          refresh_token: result.refresh_token,
        });
        setCachedUser(result.user);
        const base = process.env.NEXT_PUBLIC_TASKEASY_BASE_PATH || "";
        window.location.replace(`${base}/dashboard`);
      })
      .catch(() => {
        window.location.replace(hubLoginUrl());
      });
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center text-ink-500">
      {error || "Opening Task Easy…"}
    </div>
  );
}
