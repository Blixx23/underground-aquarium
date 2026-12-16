/**
 * Online club auctions. Bids are decided only by the database function place_auction_bid
 * (see supabase/migrations/0111_club_auctions.sql).
 * Shared by server and browser code: nothing here touches the database.
 */

/**
 * Underground Aquarium's fee on online auction sales, in basis points (800 = 8%), taken from
 * the club's card payments as Stripe's application fee. Saved onto each auction when it's
 * made, so changing it never touches past auctions.
 */
export const PLATFORM_FEE_BPS = 800;

/** The Club Auction Terms clubs agree to before connecting Stripe. A new date = a new version to agree to. */
export const CLUB_AUCTION_TERMS_VERSION = "2026-12-16";
export const CLUB_AUCTION_TERMS_PATH = "/terms/club-auctions";

/**
 * Stripe's US card fee, which Stripe takes from the club's account on every payment.
 * Clubs see ONE fee (8% total), so ours is 8% minus this: the club's total cost stays 8%.
 */
export const STRIPE_PCT_BPS = 290;
export const STRIPE_FIXED_CENTS = 30;

/** Our share of a checkout so the club's total cost (Stripe + us) is the auction's fee. */
export function ourFeeCents(totalCents: number, feeBps: number) {
  const all = Math.round((totalCents * feeBps) / 10000);
  const stripeCut = Math.round((totalCents * STRIPE_PCT_BPS) / 10000) + STRIPE_FIXED_CENTS;
  return Math.max(0, all - stripeCut);
}

export type AuctionStatus = "draft" | "live" | "ended" | "cancelled";
export type LotStatus = "open" | "sold" | "unsold" | "withdrawn";

export type Auction = {
  id: string;
  club_id: string;
  slug: string;
  title: string;
  description: string | null;
  rules: string | null;
  status: AuctionStatus;
  starts_at: string;
  ends_at: string;
  pickup_area: string | null;
  bid_increment_cents: number;
  extend_seconds: number;
  cards_enabled: boolean;
};

export type Lot = {
  id: string;
  auction_id: string;
  seller_id: string | null;
  lot_number: number;
  title: string;
  description: string | null;
  species_id: string | null;
  quantity: number;
  photos: string[];
  starting_bid_cents: number;
  current_bid_cents: number;
  bid_count: number;
  ends_at: string;
  status: LotStatus;
};

export const AUCTION_COLS =
  "id, club_id, slug, title, description, rules, status, starts_at, ends_at, pickup_area, bid_increment_cents, extend_seconds, cards_enabled";
export const LOT_COLS =
  "id, auction_id, seller_id, lot_number, title, description, species_id, quantity, photos, starting_bid_cents, current_bid_cents, bid_count, ends_at, status";

export function money(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** The lowest bid that counts right now. */
export function minNextBid(lot: Pick<Lot, "bid_count" | "current_bid_cents" | "starting_bid_cents">, increment: number) {
  return lot.bid_count === 0 ? lot.starting_bid_cents : lot.current_bid_cents + increment;
}

/** "open" = bids taken now, "soon" = live but not started, "closed" = no more bids. */
export function auctionPhase(a: Pick<Auction, "status" | "starts_at" | "ends_at">, now = Date.now()) {
  if (a.status === "draft") return "draft" as const;
  if (a.status === "cancelled") return "cancelled" as const;
  if (a.status === "ended") return "closed" as const;
  if (now < Date.parse(a.starts_at)) return "soon" as const;
  return "open" as const;
}

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "auction"
  );
}

