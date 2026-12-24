import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Take a lot off an auction, bids and all. Used by club officers and by site admins acting on a
 * report. Only while it's still open: once it has sold, the club voids the win or refunds it instead.
 * `onlyIfNoBids` is for sellers, in case a bid lands while they tap the button.
 * Everyone who bid is told their bid is off, so nobody waits on it.
 */
export async function takeDownLot(lotId: string, onlyIfNoBids = false): Promise<{ ok: true; sellerId: string | null; title: string } | { ok: false; error: string }> {
  let q = supabaseAdmin
    .from("auction_lots")
    .update({ status: "withdrawn", updated_at: new Date().toISOString() })
    .eq("id", lotId)
    .eq("status", "open");
  if (onlyIfNoBids) q = q.eq("bid_count", 0);
  const { data: lot, error } = await q.select("id, title, seller_id, auction_id, club_id").maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!lot) return { ok: false, error: "This lot can't be taken down now. It ended, was already removed, or just got a bid." };

  const [{ data: bids }, { data: auction }, { data: club }] = await Promise.all([
    supabaseAdmin.from("auction_bids").select("bidder_id").eq("lot_id", lot.id),
    supabaseAdmin.from("auctions").select("slug").eq("id", lot.auction_id).maybeSingle(),
    supabaseAdmin.from("clubs").select("slug").eq("id", lot.club_id).maybeSingle(),
  ]);
  const bidders = [...new Set((bids ?? []).map((b) => b.bidder_id as string))];
  if (bidders.length) {
    const { error: noteErr } = await supabaseAdmin.from("notifications").insert(
      bidders.map((user_id) => ({
        user_id,
        type: "auction_outbid",
        title: `${lot.title} was taken down`,
        body: "This lot is no longer in the auction. Your bid is cancelled and you don't owe anything.",
        link: `/c/${club?.slug}/auctions/${auction?.slug ?? ""}`,
      }))
    );
    if (noteErr) console.error("[lot takedown notice]", noteErr.message);
  }
  return { ok: true, sellerId: (lot.seller_id as string | null) ?? null, title: lot.title as string };
}
