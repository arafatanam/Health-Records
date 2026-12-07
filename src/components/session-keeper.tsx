"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Keeps the Supabase login fresh while a page is open.
 * The browser client refreshes the token before it expires and writes the new cookie,
 * so the app needs no proxy/middleware (which is experimental on Cloudflare Workers).
 */
export function SessionKeeper() {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.push("/login");
    });
    return () => data.subscription.unsubscribe();
  }, [router]);
  return null;
}
