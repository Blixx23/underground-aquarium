import { supabaseAdmin } from "@/lib/supabase/admin";
import { AUCTION_COLS, LOT_COLS, type Auction, type Lot } from "./shared";

export * from "./shared";

/** Server-only loaders for club auctions. */

export async function loadAuction(clubId: string, slug: string): Promise<Auction | null> {
  const { data } = await supabaseAdmin
    .from("auctions")
    .select(AUCTION_COLS)
    .eq("club_id", clubId)
    .eq("slug", slug)
    .maybeSingle();
  return (data as Auction | null) ?? null;
}

export async function loadLots(auctionId: string): Promise<Lot[]> {
  const { data } = await supabaseAdmin
    .from("auction_lots")
    .select(LOT_COLS)
    .eq("auction_id", auctionId)
    .neq("status", "withdrawn")
    .order("lot_number");
  return ((data ?? []) as Lot[]).map((l) => ({ ...l, photos: Array.isArray(l.photos) ? l.photos : [] }));
}

/** For one viewer: which lots they're winning, and their max on each. */
export async function myLeads(lotIds: string[], userId: string | null) {
  if (!userId || !lotIds.length) return {} as Record<string, number>;
  const { data } = await supabaseAdmin
    .from("auction_lot_leaders")
    .select("lot_id, leader_max_cents")
    .in("lot_id", lotIds)
    .eq("leader_id", userId);
  return Object.fromEntries((data ?? []).map((r) => [r.lot_id as string, r.leader_max_cents as number]));
}
