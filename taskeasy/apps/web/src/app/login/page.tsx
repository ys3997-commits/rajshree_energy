"use client";

import { useEffect } from "react";

function hubLoginUrl() {
  const hub = (process.env.NEXT_PUBLIC_HUB_URL || "").replace(/\/$/, "");
  return `${hub}/login`;
}

export default function LoginPage() {
  useEffect(() => {
    window.location.replace(hubLoginUrl());
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center text-ink-500">
      Opening Rajshree Hub…
    </div>
  );
}
