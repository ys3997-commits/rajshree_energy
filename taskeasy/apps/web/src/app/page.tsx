"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (user) {
      router.replace("/dashboard");
      return;
    }
    const hub = (process.env.NEXT_PUBLIC_HUB_URL || "").replace(/\/$/, "");
    window.location.replace(`${hub}/login`);
  }, [user, loading, router]);

  return (
    <div className="flex min-h-screen items-center justify-center text-ink-500">
      Loading…
    </div>
  );
}
