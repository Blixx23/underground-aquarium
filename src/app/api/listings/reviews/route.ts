import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { limit } from "@/lib/rateLimit";
import { DEAL_COLUMNS, MAX_REVIEW_LENGTH, type Deal } from "@/lib/deals/shared";
import { reviewState } from "@/lib/deals/reviews";
import { memberName, notifyDeal } from "@/lib/deals/notify";

export const dynamic = "force-dynamic";

/** Leave a review for the other person in a deal. It can't be changed afterwards. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await limit("deal", request, user.id);
  if (limited) return limited;

  const input = (await request.json().catch(() => ({}))) as { dealId?: string; rating?: number; body?: string };
  const rating = Number(input.rating);
  if (!input.dealId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Pick a star rating first." }, { status: 400 });
  }
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (body.length > MAX_REVIEW_LENGTH) {
    return NextResponse.json({ error: `Reviews are capped at ${MAX_REVIEW_LENGTH} characters.` }, { status: 400 });
  }

  const { data } = await supabaseAdmin.from("listing_deals").select(DEAL_COLUMNS).eq("id", input.dealId).maybeSingle();
  const deal = data as Deal | null;
  if (!deal || (deal.owner_id !== user.id && deal.partner_id !== user.id)) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }
  const state = await reviewState(deal, user.id);
  if (state?.kind === "done") return NextResponse.json({ error: "You already reviewed this deal." }, { status: 409 });
  if (state?.kind !== "open") return NextResponse.json({ error: "This deal isn't open for reviews." }, { status: 409 });

  const isOwner = deal.owner_id === user.id;
  const subject = isOwner ? deal.partner_id : deal.owner_id;
  const { data: saved, error } = await supabaseAdmin
    .from("deal_reviews")
    .insert({
      deal_id: deal.id,
      reviewer_id: user.id,
      subject_id: subject,
      // The poster is the seller, except on a Wanted ad.
      reviewer_role: isOwner !== deal.is_wanted ? "seller" : "buyer",
      rating,
      body: body || null,
    })
    .select("visible_at")
    .single();
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "You already reviewed this deal." }, { status: 409 });
    if (error.message.includes("review_closed")) {
      return NextResponse.json({ error: "Their review is already showing, so this deal is closed." }, { status: 409 });
    }
    console.error("[deals] review", error.message);
    return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  }

  // Say that a review exists, never what's in it, until both are showing.
  const me = await memberName(user.id);
  const bothIn = state.theyReviewed;
  const on = new Date(saved.visible_at as string).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" });
  await notifyDeal(
    subject,
    bothIn ? `${me} reviewed you too` : `${me} left you a review`,
    bothIn ? `"${deal.listing_title}": both reviews are showing now.` : `"${deal.listing_title}": leave yours to see it, or it shows on ${on}.`,
    deal,
    bothIn ? `/u/${await handleOf(subject)}?tab=reviews` : undefined
  );
  return NextResponse.json({ ok: true });
}

async function handleOf(userId: string): Promise<string> {
  const { data } = await supabaseAdmin.from("profiles").select("username").eq("id", userId).maybeSingle();
  return (data?.username as string | null) ?? "";
}
