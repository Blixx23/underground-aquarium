import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminUnlocked, LOCKED_MESSAGE } from "@/lib/admin/unlockCheck";
import { DEAL_REVIEW_REASONS } from "@/lib/deals/reviewReasons";
import { messageFromOfficial } from "@/lib/reviews/officialMessage";

export const dynamic = "force-dynamic";

/** Admin decisions on members' deal reviews: remove (with a reason), keep, or put back. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  if (!(await adminUnlocked(user.id))) return NextResponse.json({ error: LOCKED_MESSAGE, locked: true }, { status: 403 });

  const input = (await request.json().catch(() => ({}))) as {
    action?: string;
    reviewId?: string;
    reason?: string;
    message?: string;
  };
  const { data: review } = await supabaseAdmin
    .from("deal_reviews")
    .select("id, reviewer_id, status")
    .eq("id", input.reviewId ?? "")
    .maybeSingle();
  if (!review) return NextResponse.json({ error: "Review not found." }, { status: 404 });
  const now = new Date().toISOString();

  if (input.action === "restore") {
    const { error } = await supabaseAdmin
      .from("deal_reviews")
      .update({ status: "live", removed_reason: null, removed_by: null, removed_at: null })
      .eq("id", review.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (input.action !== "keep" && input.action !== "remove") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }
  const removing = input.action === "remove";
  if (removing) {
    const reason = DEAL_REVIEW_REASONS.find((r) => r.key === input.reason)?.key;
    if (!reason) return NextResponse.json({ error: "Pick a reason first." }, { status: 400 });
    const { error } = await supabaseAdmin
      .from("deal_reviews")
      .update({ status: "removed", removed_reason: reason, removed_by: user.id, removed_at: now })
      .eq("id", review.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: closed } = await supabaseAdmin
    .from("review_reports")
    .update({ status: removing ? "removed" : "kept", reviewed_by: user.id, reviewed_at: now })
    .eq("source", "member")
    .eq("review_id", review.id)
    .eq("status", "open")
    .select("reporter_id");
  const reporters = [...new Set((closed ?? []).map((r) => r.reporter_id as string | null).filter((x): x is string => !!x))];
  if (reporters.length) {
    const { error } = await supabaseAdmin.from("notifications").insert(
      reporters.map((user_id) => ({
        user_id,
        type: "report",
        title: removing ? "Report resolved" : "Report reviewed",
        body: removing
          ? "Thanks for the heads up. We removed the member review you reported."
          : "We looked at the member review you reported. It follows our rules, so it stays up.",
        link: null,
      }))
    );
    if (error) console.error("[member-reviews] notify", error.message);
  }

  const message = typeof input.message === "string" ? input.message.trim().slice(0, 4000) : "";
  const messaged =
    removing && message && review.reviewer_id ? Boolean(await messageFromOfficial(review.reviewer_id as string, message)) : false;
  return NextResponse.json({ ok: true, messaged });
}
