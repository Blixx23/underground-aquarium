import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldAlert, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import MemberReviewsAdmin from "./MemberReviewsAdmin";
import AdminReviewsList from "./AdminReviewsList";
import { loadReviews } from "./load";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Reviews" };
export const dynamic = "force-dynamic";

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; review?: string }>;
}) {
  await requireAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) {
    return (
      <main className="min-h-screen pt-28 pb-20 px-6">
        <div className="max-w-md mx-auto text-center py-20">
          <ShieldAlert className="w-10 h-10 text-ocean-600 mx-auto mb-4" />
          <h1 className="font-display text-2xl text-white mb-2">Admins only</h1>
          <p className="text-ocean-400">You don&apos;t have permission to view this page.</p>
        </div>
      </main>
    );
  }

  const { q: rawQ, review: focusId } = await searchParams;
  const q = (rawQ ?? "").trim().slice(0, 80);

  const { needsLook, recent, removed, memberReviews, setupNeeded } = await loadReviews({ q, focusId });

  return (
    <main className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-3xl mx-auto">
        <h1 className="font-display text-3xl text-white mb-1">Reviews</h1>
        <p className="text-ocean-400 mb-6">
          Shop reviews members reported, and reviews owners left on their own shop. Remove one with a reason and the
          reviewer gets a message from the Underground Aquarium account, no matter which admin account you&apos;re on.
        </p>
        {setupNeeded && (
          <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm text-amber-100">
            Reports and removals need a small database update first. Run 0104_review_moderation.sql and 0122_deal_reviews.sql in the Supabase SQL
            Editor, then reload this page.
          </div>
        )}
        <form className="mb-8 flex gap-2" action="/admin/reviews">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ocean-500" />
            <input
              name="q"
              defaultValue={q}
              placeholder="Find a shop's reviews"
              className="w-full rounded-lg border border-white/10 bg-white/5 py-2.5 pl-9 pr-3 text-base text-white placeholder:text-ocean-500 focus:border-emerald-500/40 focus:outline-none sm:text-sm"
            />
          </div>
          <button className="rounded-lg bg-emerald-500 px-4 text-sm font-semibold text-ocean-950 hover:bg-emerald-400">
            Search
          </button>
        </form>
        <AdminReviewsList needsLook={needsLook} recent={recent} removed={removed} searched={q} />
        {memberReviews && <MemberReviewsAdmin items={memberReviews} />}
      </div>
    </main>
  );
}
