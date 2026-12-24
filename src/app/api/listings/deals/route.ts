import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { limit } from "@/lib/rateLimit";
import { DEAL_COLUMNS, type Deal, type DealStatus } from "@/lib/deals/shared";
import { memberName, notifyDeal } from "@/lib/deals/notify";

export const dynamic = "force-dynamic";

/** What each answer does, who may give it, and from which statuses. */
const ACTIONS: Record<string, { by: "partner" | "owner"; from: DealStatus[]; to: DealStatus }> = {
  confirm: { by: "partner", from: ["pending", "not_received"], to: "confirmed" },
  not_received: { by: "partner", from: ["pending"], to: "not_received" },
  not_me: { by: "partner", from: ["pending"], to: "not_me" },
  // The seller picked the wrong person. Only before they answer, so "I haven't received it" can't be erased.
  cancel: { by: "owner", from: ["pending"], to: "cancelled" },
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await limit("deal", request, user.id);
  if (limited) return limited;

  const { dealId, action } = (await request.json().catch(() => ({}))) as { dealId?: string; action?: string };
  const rule = action && Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  if (!dealId || !rule) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const { data } = await supabaseAdmin.from("listing_deals").select(DEAL_COLUMNS).eq("id", dealId).maybeSingle();
  const deal = data as Deal | null;
  if (!deal || (rule.by === "partner" ? deal.partner_id : deal.owner_id) !== user.id) {
    return NextResponse.json({ error: "Deal not found." }, { status: 404 });
  }
  // On a Wanted ad the poster is the one receiving, so there's nothing for the other person to be missing.
  if (action === "not_received" && deal.is_wanted) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const now = new Date().toISOString();
  const { data: changed, error } = await supabaseAdmin
    .from("listing_deals")
    .update({
      status: rule.to,
      ...(rule.by === "partner" ? { responded_at: now } : {}),
      ...(rule.to === "confirmed" ? { confirmed_at: now } : {}),
    })
    .eq("id", deal.id)
    .in("status", rule.from)
    .select("id");
  if (error) return NextResponse.json({ error: "That didn't save. Try again." }, { status: 500 });
  if (!changed?.length) {
    return NextResponse.json({ error: "This was already answered. Refresh to see the latest." }, { status: 409 });
  }

  if (rule.by === "partner") {
    const me = await memberName(user.id);
    const about = `"${deal.listing_title}"`;
    if (rule.to === "confirmed") {
      await notifyDeal(deal.owner_id, deal.is_wanted ? `${me} confirmed your deal` : `${me} got it`, `${about} is confirmed by both of you. Leave them a review.`, deal);
    } else if (rule.to === "not_received") {
      await notifyDeal(deal.owner_id, `${me} hasn't received it yet`, `${about}: send them an update, or the tracking number if you shipped it.`, deal);
    } else {
      await notifyDeal(deal.owner_id, `${me} says that wasn't them`, `${about}: you can pick someone else from My Listings.`, deal);
    }
  }
  return NextResponse.json({ ok: true, status: rule.to });
}
