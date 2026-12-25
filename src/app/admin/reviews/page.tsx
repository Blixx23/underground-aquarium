import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldAlert, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminMemberReviews } from "@/lib/deals/adminReviews";
import MemberReviewsAdmin from "./MemberReviewsAdmin";
import AdminReviewsList, { type AdminReview, type RemovedReview } from "./AdminReviewsList";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Reviews" };
export const dynamic = "force-dynamic";

type ReviewRow = {
  id: string;
  store_id: string;
  user_id: string | null;
  rating: number;
  body: string | null;
  created_at: string;
};
type ReportRow = {
  id: string;
  review_id: string;
  reporter_id: string | null;
  reason: string;
  details: string | null;
  created_at: string;
};

const REVIEW_COLS = "id, store_id, user_id, rating, body, created_at";

function chunks<T>(list: T[], size = 150): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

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

  const memberReviews = await adminMemberReviews();

  // Open reports. If the table isn't there yet, say so instead of looking empty.
  const { data: reportRows, error: reportErr } = await supabaseAdmin
    .from("review_reports")
    .select("id, review_id, reporter_id, reason, details, created_at")
    // Member reviews share this table; their reports are handled in their own section below.
    .eq("source", "shop")
    .eq("status", "open")
    .order("created_at", { ascending: true })
    .limit(500);
  const setupNeeded = Boolean(reportErr);
  const reports = (reportRows ?? []) as ReportRow[];

  // Owners who reviewed their own shop. Found by owner, not by scanning every
  // review, so it stays quick as the site grows. The database blocks new ones;
  // this catches reviews written before the owner claimed the shop.
  const { data: claimedRows } = await supabaseAdmin
    .from("fish_stores")
    .select("id, claimed_by")
    .not("claimed_by", "is", null)
    .limit(5000);
  const ownerOf = new Map<string, Set<string>>();
  for (const s of claimedRows ?? []) {
    const uid = s.claimed_by as string;
    if (!ownerOf.has(uid)) ownerOf.set(uid, new Set());
    ownerOf.get(uid)!.add(s.id as string);
  }
  const selfReviews: ReviewRow[] = [];
  for (const ids of chunks(Array.from(ownerOf.keys()))) {
    const { data } = await supabaseAdmin.from("store_reviews").select(REVIEW_COLS).in("user_id", ids);
    for (const r of (data ?? []) as ReviewRow[]) {
      if (r.user_id && ownerOf.get(r.user_id)?.has(r.store_id)) selfReviews.push(r);
    }
  }
  const selfIds = new Set(selfReviews.map((r) => r.id));

  // Reviewed reviews: reported ones, plus one opened from a shop page link.
  const wantIds = Array.from(new Set([...reports.map((r) => r.review_id), ...(focusId ? [focusId] : [])])).filter(
    (id) => !selfIds.has(id)
  );
  const flagged: ReviewRow[] = [...selfReviews];
  for (const ids of chunks(wantIds)) {
    const { data } = await supabaseAdmin.from("store_reviews").select(REVIEW_COLS).in("id", ids);
    flagged.push(...((data ?? []) as ReviewRow[]));
  }
  // A reported review its author deleted needs nothing more: close those
  // reports so they stop counting in the menu badge.
  const present = new Set(flagged.map((r) => r.id));
  const orphanReports = reports.filter((r) => !present.has(r.review_id)).map((r) => r.id);
  if (orphanReports.length) {
    await supabaseAdmin
      .from("review_reports")
      .update({ status: "removed", reviewed_at: new Date().toISOString() })
      .in("id", orphanReports);
  }

  // Recent reviews, or every review for shops matching the search.
  let recent: ReviewRow[] = [];
  if (q) {
    const { data: shops } = await supabaseAdmin
      .from("fish_stores")
      .select("id")
      .ilike("name", `%${q.replace(/[%_,()]/g, " ")}%`)
      .limit(30);
    const shopIds = (shops ?? []).map((s) => s.id as string);
    if (shopIds.length) {
      const { data } = await supabaseAdmin
        .from("store_reviews")
        .select(REVIEW_COLS)
        .in("store_id", shopIds)
        .order("created_at", { ascending: false })
        .limit(200);
      recent = (data ?? []) as ReviewRow[];
    }
  } else {
    const { data } = await supabaseAdmin
      .from("store_reviews")
      .select(REVIEW_COLS)
      .order("created_at", { ascending: false })
      .limit(40);
    recent = (data ?? []) as ReviewRow[];
  }

  // Removed reviews, newest first.
  const { data: removedRows } = setupNeeded
    ? { data: [] }
    : await supabaseAdmin
        .from("review_removals")
        .select("id, store_id, reviewer_id, rating, body, reason, message, message_thread_id, removed_by, restored_at, created_at")
        .order("created_at", { ascending: false })
        .limit(40);

  // Names for shops and people.
  const allReviews = [...flagged, ...recent];
  const storeIds = new Set<string>(allReviews.map((r) => r.store_id));
  const peopleIds = new Set<string>();
  for (const r of allReviews) if (r.user_id) peopleIds.add(r.user_id);
  for (const r of reports) if (r.reporter_id) peopleIds.add(r.reporter_id);
  for (const r of removedRows ?? []) {
    if (r.store_id) storeIds.add(r.store_id as string);
    if (r.reviewer_id) peopleIds.add(r.reviewer_id as string);
    if (r.removed_by) peopleIds.add(r.removed_by as string);
  }
  const shopById = new Map<string, { name: string; slug: string | null }>();
  for (const ids of chunks(Array.from(storeIds))) {
    const { data } = await supabaseAdmin.from("fish_stores").select("id, name, slug").in("id", ids);
    for (const s of data ?? []) shopById.set(s.id as string, { name: (s.name as string) || "A shop", slug: (s.slug as string) ?? null });
  }
  const personById = new Map<string, { name: string; username: string | null }>();
  for (const ids of chunks(Array.from(peopleIds))) {
    const { data } = await supabaseAdmin.from("profiles").select("id, username, full_name").in("id", ids);
    for (const p of data ?? []) {
      personById.set(p.id as string, {
        name: (p.full_name as string) || (p.username as string) || "Aquarist",
        username: (p.username as string) ?? null,
      });
    }
  }

  const reportsByReview = new Map<string, ReportRow[]>();
  for (const r of reports) {
    if (!reportsByReview.has(r.review_id)) reportsByReview.set(r.review_id, []);
    reportsByReview.get(r.review_id)!.push(r);
  }

  const toItem = (r: ReviewRow): AdminReview => {
    const shop = shopById.get(r.store_id);
    const person = r.user_id ? personById.get(r.user_id) : undefined;
    return {
      id: r.id,
      shopName: shop?.name ?? "A shop",
      shopSlug: shop?.slug ?? null,
      reviewerName: person?.name ?? "Deleted account",
      reviewerUsername: person?.username ?? null,
      hasReviewer: Boolean(r.user_id),
      rating: r.rating,
      body: r.body,
      createdAt: r.created_at,
      ownerSelf: selfIds.has(r.id),
      reports: (reportsByReview.get(r.id) ?? []).map((rep) => ({
        reason: rep.reason,
        details: rep.details,
        reporterName: rep.reporter_id ? personById.get(rep.reporter_id)?.name ?? "A member" : "A member",
        createdAt: rep.created_at,
      })),
    };
  };

  // Focused review first, then reported/self reviews oldest first.
  const needsLook = flagged
    .map(toItem)
    .sort((a, b) => (a.id === focusId ? -1 : b.id === focusId ? 1 : a.createdAt.localeCompare(b.createdAt)));
  const flaggedIds = new Set(needsLook.map((r) => r.id));
  const recentItems = recent.filter((r) => !flaggedIds.has(r.id)).map(toItem);

  const removed: RemovedReview[] = (removedRows ?? []).map((r) => ({
    id: r.id as string,
    shopName: shopById.get(r.store_id as string)?.name ?? "A shop",
    reviewerName: r.reviewer_id ? personById.get(r.reviewer_id as string)?.name ?? "Aquarist" : "Deleted account",
    rating: (r.rating as number) ?? 0,
    body: (r.body as string | null) ?? null,
    reason: r.reason as string,
    messaged: Boolean(r.message_thread_id),
    removedBy: r.removed_by ? personById.get(r.removed_by as string)?.name ?? "An admin" : "An admin",
    restored: Boolean(r.restored_at),
    createdAt: r.created_at as string,
  }));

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
        <AdminReviewsList needsLook={needsLook} recent={recentItems} removed={removed} searched={q} />
        {memberReviews && <MemberReviewsAdmin items={memberReviews} />}
      </div>
    </main>
  );
}
