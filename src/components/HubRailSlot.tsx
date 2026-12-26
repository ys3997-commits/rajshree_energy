"use client";

import { useLayoutEffect, useState } from "react";

export function HubRailSlot({ children }: { children: React.ReactNode }) {
  const [framed, setFramed] = useState(false);

  useLayoutEffect(() => {
    if (window.self !== window.top) {
      document.documentElement.classList.add("hub-embedded");
      setFramed(true);
    }
  }, []);

  if (framed) return null;
  return children;
}
