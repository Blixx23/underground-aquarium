import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isTeen } from "@/lib/age/server";
import { TEEN_AUCTIONS } from "@/lib/age/rules";
import { limit } from "@/lib/rateLimit";
import { canSeeClubSite, getClubViewer, readFeatures } from "@/lib/clubs/site";
import { money } from "@/lib/auctions/core";

/**
 * Place a bid. The database function place_auction_bid decides everything (time, amount,
 * max bids, the end-time extension) in one locked step, so this route only checks who
 * may bid and passes it on. Body: { lotId, maxCents }
 */

const err = (message: string, status = 400, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error: message, ...extra }, { status });

const WHY: Record<string, string> = {
  not_found: "That lot is gone.",
  not_open: "Bidding hasn't opened yet.",
  ended: "Bidding on this lot has ended.",
  own_lot: "You can't bid on your own lot.",
  too_low: "Your bid is too low.",
  not_higher: "You're already winning. To raise your max, enter more than your current max.",
};

export async function POST(req: Request) {
  let b: { lotId?: string; maxCents?: number };
  try {
    b = await req.json();
  } catch {
    return err("Invalid request.");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in to bid.", 401);

  const maxCents = Math.round(Number(b.maxCents));
  if (!Number.isFinite(maxCents) || maxCents < 1 || maxCents > 10_000_000) return err("Enter a bid in dollars.");

  const { data: lot } = await supabaseAdmin
    .from("auction_lots")
    .select("id, club_id, auction_id, title")
    .eq("id", b.lotId ?? "")
    .maybeSingle();
  if (!lot) return err(WHY.not_found, 404);
  const { data: club } = await supabaseAdmin.from("clubs").select("id, slug, features").eq("id", lot.club_id).maybeSingle();
  if (!club) return err(WHY.not_found, 404);
  const viewer = await getClubViewer(club.id, user.id);
  if (!canSeeClubSite(readFeatures(club.features), viewer)) return err(WHY.not_found, 404);
  if (await isTeen(user.id)) return err(TEEN_AUCTIONS, 403);
  if (!viewer.isMember) return err("Join the club to bid in its auctions.", 403);

  const limited = await limit("bid", req, user.id);
  if (limited) return limited;

  const { data, error } = await supabaseAdmin.rpc("place_auction_bid", {
    p_lot: lot.id,
    p_bidder: user.id,
    p_max_cents: maxCents,
  });
  if (error) return err(error.message, 500);
  const r = data as { ok: boolean; error?: string; min?: number; price?: number; leading?: boolean; ends_at?: string; outbid?: string | null };
  if (!r.ok) {
    const msg = r.error === "too_low" && r.min ? `Your bid is too low. The lowest bid now is ${money(r.min)}.` : WHY[r.error ?? ""] ?? "Couldn't place that bid.";
    return err(msg, 409, { code: r.error, min: r.min ?? null });
  }

  // Tell the person who just lost the lead (bell, then email at their chosen pace).
  if (r.outbid && r.outbid !== user.id) {
    const { data: auc } = await supabaseAdmin.from("auctions").select("slug").eq("id", lot.auction_id).maybeSingle();
    await supabaseAdmin.from("notifications").insert({
      user_id: r.outbid,
      type: "auction_outbid",
      title: `You've been outbid on ${lot.title}`,
      body: `The price is now ${money(r.price ?? 0)}. Bid again before it ends.`,
      link: `/c/${club.slug}/auctions/${auc?.slug ?? ""}#lot-${lot.id}`,
    });
  }

  return NextResponse.json({ ok: true, price: r.price, leading: r.leading, endsAt: r.ends_at });
}
