"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { markBrowserSession } from "@/lib/auth/browserSession";

function SsoCompleteInner() {
  const params = useSearchParams();

  useEffect(() => {
    markBrowserSession();
    const next = params.get("next") || "/";
    window.location.replace(next.startsWith("/") ? next : "/");
  }, [params]);

  return <p style={{ padding: "2rem" }}>Opening Yura Books…</p>;
}

export default function SsoCompletePage() {
  return (
    <Suspense fallback={<p style={{ padding: "2rem" }}>Opening Yura Books…</p>}>
      <SsoCompleteInner />
    </Suspense>
  );
}
