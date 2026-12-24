import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { limit } from "@/lib/rateLimit";
import { DEAL_REVIEW_REASONS } from "@/lib/deals/reviewReasons";

export const dynamic = "force-dynamic";

/** The flag on a member's review. Lands in /admin/reviews next to shop reviews. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in to report a review." }, { status: 401 });
  const limited = await limit("report", request, user.id);
  if (limited) return limited;

  const input = (await request.json().catch(() => ({}))) as { reviewId?: string; reason?: string; details?: string };
  const reason = DEAL_REVIEW_REASONS.find((r) => r.key === input.reason)?.key;
  if (!input.reviewId || !reason) return NextResponse.json({ error: "Pick a reason first." }, { status: 400 });

  const { data: review } = await supabaseAdmin
    .from("deal_reviews")
    .select("id, reviewer_id")
    .eq("id", input.reviewId)
    .eq("status", "live")
    .lte("visible_at", new Date().toISOString())
    .maybeSingle();
  if (!review) return NextResponse.json({ error: "That review is gone already." }, { status: 404 });
  if (review.reviewer_id === user.id) return NextResponse.json({ error: "That's your own review." }, { status: 400 });

  const { error } = await supabaseAdmin.from("review_reports").insert({
    source: "member",
    review_id: review.id,
    reporter_id: user.id,
    reason,
    details: typeof input.details === "string" ? input.details.trim().slice(0, 1000) || null : null,
  });
  // 23505: they already reported it and it's still waiting, which is fine.
  if (error && error.code !== "23505") {
    console.error("[deals] report", error.message);
    return NextResponse.json({ error: "Couldn't send the report. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
