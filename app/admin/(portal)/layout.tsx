import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import AdminShell from "./admin-shell";

export const dynamic = "force-dynamic";

// Sign-in copied from the tokenrocket.ca build (app/admin/(portal)/layout.tsx):
// Supabase Auth plus a row in admin_users. Every Admin route handler and RLS
// check the same role again.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getAdminUser(await createClient());
  if (!user) redirect("/admin/login");
  return <AdminShell>{children}</AdminShell>;
}
