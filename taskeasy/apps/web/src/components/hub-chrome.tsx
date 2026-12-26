"use client";

import { useLayoutEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { HubAppRail } from "@/components/hub-app-rail";

export function HubChrome({
  children,
  embedded = false,
}: {
  children: React.ReactNode;
  embedded?: boolean;
}) {
  const pathname = usePathname();
  const [framed, setFramed] = useState(embedded);

  useLayoutEffect(() => {
    if (window.self !== window.top) {
      document.documentElement.classList.add("hub-embedded");
      setFramed(true);
    }
  }, []);

  if (pathname.startsWith("/login") || pathname.startsWith("/sso")) {
    return children;
  }

  return (
    <div className="hub-frame">
      {framed ? null : <HubAppRail />}
      <div className="hub-frame-app">{children}</div>
    </div>
  );
}
