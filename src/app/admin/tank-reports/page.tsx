import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import TankReportsWaiting from "./Waiting";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Tank reports" };

export const dynamic = "force-dynamic";

export default async function AdminTankReportsPage() {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!me?.is_admin) {
    return (
      <main className="min-h-screen pt-28 pb-20 px-6">
        <div className="max-w-md mx-auto text-center py-20">
          <ShieldAlert className="w-10 h-10 text-ocean-600 mx-auto mb-4" />
          <h1 className="font-display text-2xl text-white mb-2">Admins only</h1>
          <p className="text-ocean-400">
            You don&apos;t have permission to view this page.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-3xl mx-auto">
        <h1 className="font-display text-3xl text-white mb-1">Tank reports</h1>
        <p className="text-ocean-400 mb-8">
          Community tanks members flagged with &quot;Report this tank&quot;.
          Open the tank to look, then make it private if it shouldn&apos;t be
          public, mark the report resolved if you&apos;ve handled it another
          way, or dismiss it if there&apos;s nothing wrong.
        </p>
        <TankReportsWaiting />
      </div>
    </main>
  );
}
