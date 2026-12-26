"use client";

import { useLayoutEffect } from "react";

export function HubEmbedClass() {
  useLayoutEffect(() => {
    if (window.self !== window.top) {
      document.documentElement.classList.add("hub-embedded");
    }
  }, []);
  return null;
}
