import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adminUnlocked, LOCKED_MESSAGE } from "@/lib/admin/unlockCheck";
import { REVIEW_REASONS } from "@/lib/reviews/reasons";
import { messageFromOfficial } from "@/lib/reviews/officialMessage";

export const dynamic = "force-dynamic";

/**
 * Admin decisions on shop reviews:
 *  - remove:  copy the review into review_removals (with the reason and the
 *             message), delete it and its owner reply, message the reviewer
 *             from the Underground Aquarium account, close its open reports.
 *  - keep:    close its open reports; the review stays up.
 *  - restore: put a removed review back exactly as it was (for mistakes).
 */
type Body = {
  action?: string;
  reviewId?: string;
  removalId?: string;
  reason?: string;
  message?: string;
  sendMessage?: boolean;
};

async function notify(userIds: string[], title: string, body: string, link: string | null) {
  for (const user_id of userIds) {
    try {
      await supabaseAdmin.from("notifications").insert({ user_id, type: "report", title, body, link });
    } catch {
      /* best-effort */
    }
  }
}

function errText(err: unknown): string {
  if (err && typeof err === "object") {
    const e = err as { message?: string; details?: string };
    return [e.message, e.details].filter(Boolean).join(" ") || "Something went wrong.";
  }
  return "Something went wrong.";
}

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const action = body.action ?? "";
  if (!["remove", "keep", "restore"].includes(action)) {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  if (!(await adminUnlocked(user.id))) return NextResponse.json({ error: LOCKED_MESSAGE, locked: true }, { status: 403 });

  const now = new Date().toISOString();

  if (action === "restore") {
    const removalId = typeof body.removalId === "string" ? body.removalId : "";
    const { data: rem } = await supabaseAdmin
      .from("review_removals")
      .select("id, review_id, store_id, reviewer_id, rating, body, review_created_at, restored_at")
      .eq("id", removalId)
      .maybeSingle();
    if (!rem) return NextResponse.json({ error: "Removal not found." }, { status: 404 });
    if (rem.restored_at) return NextResponse.json({ error: "Already put back." }, { status: 409 });
    if (!rem.reviewer_id) return NextResponse.json({ error: "That member's account is gone, so it can't go back." }, { status: 400 });
    const { error } = await supabaseAdmin.from("store_reviews").insert({
      id: rem.review_id,
      store_id: rem.store_id,
      user_id: rem.reviewer_id,
      rating: rem.rating,
      body: rem.body,
      created_at: rem.review_created_at ?? now,
    });
    if (error) return NextResponse.json({ error: errText(error) }, { status: 500 });
    await supabaseAdmin.from("review_removals").update({ restored_at: now }).eq("id", rem.id);
    await revalidateShop(rem.store_id as string | null);
    return NextResponse.json({ ok: true });
  }

  const reviewId = typeof body.reviewId === "string" ? body.reviewId : "";
  const { data: review } = await supabaseAdmin
    .from("store_reviews")
    .select("id, store_id, user_id, rating, body, created_at")
    .eq("id", reviewId)
    .maybeSingle();
  if (!review) return NextResponse.json({ error: "That review is already gone." }, { status: 404 });

  const { data: openReports } = await supabaseAdmin
    .from("review_reports")
    .select("id, reporter_id")
    .eq("review_id", reviewId)
    .eq("status", "open");
  const reportIds = (openReports ?? []).map((r) => r.id as string);
  const reporterIds = Array.from(
    new Set((openReports ?? []).map((r) => r.reporter_id as string | null).filter((x): x is string => Boolean(x)))
  );

  const { data: shop } = await supabaseAdmin
    .from("fish_stores")
    .select("name, slug")
    .eq("id", review.store_id)
    .maybeSingle();
  const shopName = (shop?.name as string) || "the shop";
  const shopLink = shop?.slug ? `/stores/${shop.slug}?tab=reviews` : null;

  if (action === "keep") {
    if (reportIds.length) {
      await supabaseAdmin
        .from("review_reports")
        .update({ status: "kept", reviewed_by: user.id, reviewed_at: now })
        .in("id", reportIds);
    }
    await notify(
      reporterIds,
      "Report reviewed",
      `We looked at the review on ${shopName} you reported. It follows our review rules, so it stays up.`,
      shopLink
    );
    return NextResponse.json({ ok: true });
  }

  // remove
  const reason = REVIEW_REASONS.find((r) => r.key === body.reason)?.key;
  if (!reason) return NextResponse.json({ error: "Pick a reason first." }, { status: 400 });
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
  const sendMessage = body.sendMessage !== false && !!message && !!review.user_id;

  // Keep a private copy first, so nothing is lost if a later step fails.
  const { data: removal, error: logErr } = await supabaseAdmin
    .from("review_removals")
    .insert({
      review_id: review.id,
      store_id: review.store_id,
      reviewer_id: review.user_id,
      rating: review.rating,
      body: review.body,
      review_created_at: review.created_at,
      reason,
      message: sendMessage ? message : null,
      removed_by: user.id,
    })
    .select("id")
    .single();
  if (logErr) {
    const hint = /review_removals/i.test(logErr.message ?? "") ? " Run 0104_review_moderation.sql in Supabase first." : "";
    return NextResponse.json({ error: errText(logErr) + hint }, { status: 500 });
  }

  await supabaseAdmin.from("review_responses").delete().eq("review_id", review.id);
  const { error: delErr } = await supabaseAdmin.from("store_reviews").delete().eq("id", review.id);
  if (delErr) {
    await supabaseAdmin.from("review_removals").delete().eq("id", removal.id);
    return NextResponse.json({ error: errText(delErr) }, { status: 500 });
  }

  if (reportIds.length) {
    await supabaseAdmin
      .from("review_reports")
      .update({ status: "removed", reviewed_by: user.id, reviewed_at: now })
      .in("id", reportIds);
  }

  let messaged = false;
  if (sendMessage) {
    const threadId = await messageFromOfficial(review.user_id as string, message);
    if (threadId) {
      messaged = true;
      await supabaseAdmin.from("review_removals").update({ message_thread_id: threadId }).eq("id", removal.id);
    }
  }

  await notify(
    reporterIds.filter((id) => id !== review.user_id),
    "Report resolved",
    `Thanks for the heads up. We removed the review on ${shopName} that you reported.`,
    shopLink
  );
  await revalidateShop(review.store_id as string | null, shop?.slug as string | undefined);
  return NextResponse.json({ ok: true, messaged });
}

async function revalidateShop(storeId: string | null, slug?: string) {
  let s = slug;
  if (!s && storeId) {
    const { data } = await supabaseAdmin.from("fish_stores").select("slug").eq("id", storeId).maybeSingle();
    s = (data?.slug as string | undefined) ?? undefined;
  }
  if (s) revalidatePath(`/stores/${s}`);
  revalidatePath("/stores");
}
