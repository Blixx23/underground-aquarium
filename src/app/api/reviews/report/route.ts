import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { limit } from "@/lib/rateLimit";
import { REVIEW_REASONS } from "@/lib/reviews/reasons";

export const dynamic = "force-dynamic";

/**
 * The flag on a shop review. Any signed-in member can report someone else's
 * review (shop owners especially). It lands in /admin/reviews as a queue item.
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  {
    const limited = await limit("report", req, user?.id);
    if (limited) return limited;
  }
  if (!user) return NextResponse.json({ error: "Please sign in to report a review." }, { status: 401 });

  let body: { reviewId?: string; reason?: string; details?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const reviewId = typeof body.reviewId === "string" ? body.reviewId : "";
  const reason = REVIEW_REASONS.find((r) => r.key === body.reason && r.reportable)?.key;
  if (!reviewId || !reason) return NextResponse.json({ error: "Pick a reason first." }, { status: 400 });
  const details = typeof body.details === "string" ? body.details.trim().slice(0, 1000) || null : null;

  const { data: review } = await supabaseAdmin
    .from("store_reviews")
    .select("id, store_id, user_id")
    .eq("id", reviewId)
    .maybeSingle();
  if (!review) return NextResponse.json({ error: "That review is gone already." }, { status: 404 });
  if (review.user_id === user.id) {
    return NextResponse.json({ error: "That's your own review. You can edit or delete it instead." }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("review_reports").insert({
    review_id: reviewId,
    store_id: review.store_id,
    reporter_id: user.id,
    reason,
    details,
  });
  if (error) {
    // Already reported by this member and still waiting: that's fine.
    if (error.code === "23505") return NextResponse.json({ ok: true });
    console.error("Review report failed:", error.message);
    return NextResponse.json({ error: "Couldn't send the report. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
