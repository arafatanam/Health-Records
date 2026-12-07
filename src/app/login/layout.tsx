import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Signed-in doctors skip the login page.
export default async function LoginLayout({ children }: LayoutProps<"/login">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/patients");
  return children;
}
