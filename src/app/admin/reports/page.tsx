import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import Link from "next/link";
import ReviewList from "@/components/admin/ReviewList";
import SuspendedMembersList, {
  type SuspendedMember,
} from "./SuspendedMembersList";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Reports" };

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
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

  // Everyone currently suspended, so an admin can lift a suspension here.
  const { data: suspendedRows } = await supabaseAdmin
    .from("profiles")
    .select("id, username, full_name, suspended_at, suspended_reason")
    .not("suspended_at", "is", null)
    .order("suspended_at", { ascending: false })
    .limit(200);
  const suspended: SuspendedMember[] = (suspendedRows ?? []).map((p) => ({
    id: p.id as string,
    username: (p.username as string | null) ?? null,
    full_name: (p.full_name as string | null) ?? null,
    suspended_at: (p.suspended_at as string | null) ?? null,
    suspended_reason: (p.suspended_reason as string | null) ?? null,
  }));

  return (
    <main className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-3xl mx-auto">
        <h1 className="font-display text-3xl text-white mb-1">Reports</h1>
        <p className="text-ocean-400 mb-6">
          Everything members flagged: posts, ads, profiles, tanks and reviews. Open it, take it down if it breaks the
          rules, or dismiss it. To look through every review, open <Link href="/admin/reviews" className="text-sky-800 underline">Reviews</Link>.
        </p>
        <ReviewList keys={["reports", "tanks", "reviews"]} empty="No reports. Nothing members flagged is waiting." />
        <SuspendedMembersList initialMembers={suspended} />
      </div>
    </main>
  );
}
