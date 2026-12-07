import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import "./globals.css";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";
import { isDemoMode } from "@/lib/ai/claude";
import { SessionKeeper } from "@/components/session-keeper";

export const metadata: Metadata = {
  title: "OncoRecords",
  description: "Oncology report capture and case summaries for doctors",
};

async function UserMenu() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  return (
    <div className="flex items-center gap-4 text-sm text-slate-600">
      <span className="hidden sm:inline">{data.user.email}</span>
      <SessionKeeper />
      <form action={signOut}>
        <button className="rounded-md px-2 py-1 hover:bg-slate-100">Sign out</button>
      </form>
    </div>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
            <Link href="/patients" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-teal-600 text-sm text-white">O</span>
              OncoRecords
              {isDemoMode() && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  Demo AI
                </span>
              )}
            </Link>
            <Suspense fallback={null}>
              <UserMenu />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
