import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isTeen } from "@/lib/age/server";
import { TEEN_AUCTIONS } from "@/lib/age/rules";
import { takeDownLot } from "@/lib/auctions/takedown";
import { limit } from "@/lib/rateLimit";
import { canSeeClubSite, getClubViewer, readFeatures } from "@/lib/clubs/site";
import { PLATFORM_FEE_BPS, slugify } from "@/lib/auctions/core";
import { clubAcceptedTerms, refreshCardsReady } from "@/lib/auctions/payments";

/**
 * Running a club auction (everything but bidding, which has its own route).
 *   create        officer  { clubId, title, startsAt, endsAt, description?, rules?, pickupArea?, incrementCents? }
 *   update        officer  { auctionId, ...same fields }        (before bidding opens)
 *   go_live       officer  { auctionId }                         draft -> live
 *   cancel        officer  { auctionId }                         (no bids yet)
 *   add_lot       member   { auctionId, title, description?, quantity?, startingBidCents?, photos?, speciesId? }
 *   withdraw_lot  seller or officer { lotId }                    (no bids yet)
 *   mark_paid     officer  { lotId, paid: "unpaid" | "void" }   (card payments mark themselves paid)
 */

const MAX_LOTS_PER_SELLER = 40;
/** Lots end one after another, this far apart, so bidders can follow them in order. */
const STAGGER_SECONDS = 20;

type Body = {
  action?: string;
  clubId?: string;
  auctionId?: string;
  lotId?: string;
  title?: string;
  description?: string | null;
  rules?: string | null;
  pickupArea?: string | null;
  startsAt?: string;
  endsAt?: string;
  incrementCents?: number;
  quantity?: number;
  startingBidCents?: number;
  photos?: unknown;
  speciesId?: string | null;
  paid?: string;
};

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const clean = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || null;
};
const lotEnd = (auctionEnds: string, lotNumber: number) =>
  new Date(Date.parse(auctionEnds) + (lotNumber - 1) * STAGGER_SECONDS * 1000).toISOString();

function ownPhotoUrls(raw: unknown): string[] | null {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > 6) return null;
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/feed-photos/`;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  return raw.every((u) => typeof u === "string" && u.startsWith(base)) ? (raw as string[]) : null;
}

function dates(b: Body): { starts: string; ends: string } | string {
  const s = Date.parse(b.startsAt ?? "");
  const e = Date.parse(b.endsAt ?? "");
  if (!Number.isFinite(s) || !Number.isFinite(e)) return "Pick a start and end time.";
  if (e <= s) return "The auction has to end after it starts.";
  if (e - s < 30 * 60 * 1000) return "Give bidders at least 30 minutes.";
  if (e - s > 14 * 86400 * 1000) return "An auction can run up to 14 days.";
  return { starts: new Date(s).toISOString(), ends: new Date(e).toISOString() };
}

export async function POST(req: Request) {
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return err("Invalid request.");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);
  const action = b.action ?? "";

  // Work out the club, auction and lot this is about.
  type LotRow = { id: string; auction_id: string; seller_id: string | null; bid_count: number; status: string };
  type AuctionRow = { id: string; club_id: string; status: string; starts_at: string; ends_at: string };
  let lot: LotRow | null = null;
  let auctionId = b.auctionId ?? null;
  let clubId = b.clubId ?? null;
  if (action === "withdraw_lot" || action === "mark_paid") {
    const { data } = await supabaseAdmin
      .from("auction_lots")
      .select("id, auction_id, seller_id, bid_count, status")
      .eq("id", b.lotId ?? "")
      .maybeSingle();
    if (!data) return err("That lot is gone.", 404);
    lot = data as LotRow;
    auctionId = data.auction_id as string;
  }
  let auction: AuctionRow | null = null;
  if (action !== "create") {
    const { data } = await supabaseAdmin
      .from("auctions")
      .select("id, club_id, status, starts_at, ends_at")
      .eq("id", auctionId ?? "")
      .maybeSingle();
    if (!data) return err("That auction is gone.", 404);
    auction = data as AuctionRow;
    clubId = data.club_id as string;
  }
  const { data: club } = await supabaseAdmin.from("clubs").select("id, features").eq("id", clubId ?? "").maybeSingle();
  if (!club) return err("Club not found.", 404);
  const viewer = await getClubViewer(club.id, user.id);
  if (!canSeeClubSite(readFeatures(club.features), viewer)) return err("Not found.", 404);
  const officerOnly = () => (viewer.isOfficer ? null : err("Only club officers can do that.", 403));
  const notStarted = () => auction!.status === "draft" || (auction!.status === "live" && Date.now() < Date.parse(auction!.starts_at));
  const now = new Date().toISOString();

  switch (action) {
    case "create": {
      const no = officerOnly();
      if (no) return no;
      // Online auctions are card only, paid straight to the club's own Stripe.
      if (!(await refreshCardsReady(club.id))) {
        return err("Connect your club's Stripe account first. Auctions are paid by card, straight to your club.");
      }
      if (!(await clubAcceptedTerms(club.id))) {
        return err("The Club Auction Terms have been updated. An owner or admin needs to agree to them in Club HQ first.");
      }
      const title = clean(b.title, 120);
      if (!title) return err("Give the auction a name.");
      const d = dates(b);
      if (typeof d === "string") return err(d);
      const inc = Math.round(Number(b.incrementCents ?? 100));
      const { data, error } = await supabaseAdmin
        .from("auctions")
        .insert({
          club_id: club.id,
          slug: `${slugify(title)}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          description: clean(b.description, 5000),
          rules: clean(b.rules, 5000),
          pickup_area: clean(b.pickupArea, 120),
          starts_at: d.starts,
          ends_at: d.ends,
          bid_increment_cents: Number.isFinite(inc) ? Math.min(10000, Math.max(25, inc)) : 100,
          platform_fee_bps: PLATFORM_FEE_BPS,
          cards_enabled: true,
          created_by: user.id,
        })
        .select("id, slug")
        .single();
      if (error || !data) return err(error?.message ?? "Couldn't make the auction.", 500);
      return NextResponse.json({ ok: true, id: data.id, slug: data.slug });
    }

    case "update": {
      const no = officerOnly();
      if (no) return no;
      if (!notStarted()) return err("Bidding has started, so the auction can't be changed now.");
      const title = clean(b.title, 120);
      if (!title) return err("Give the auction a name.");
      const d = dates(b);
      if (typeof d === "string") return err(d);
      const inc = Math.round(Number(b.incrementCents ?? 100));
      const { error } = await supabaseAdmin
        .from("auctions")
        .update({
          title,
          description: clean(b.description, 5000),
          rules: clean(b.rules, 5000),
          pickup_area: clean(b.pickupArea, 120),
          starts_at: d.starts,
          ends_at: d.ends,
          bid_increment_cents: Number.isFinite(inc) ? Math.min(10000, Math.max(25, inc)) : 100,
          updated_at: now,
        })
        .eq("id", auction!.id);
      if (error) return err(error.message, 500);
      // Lots follow the new end time.
      const { data: lots } = await supabaseAdmin.from("auction_lots").select("id, lot_number").eq("auction_id", auction!.id);
      for (const l of lots ?? []) {
        await supabaseAdmin.from("auction_lots").update({ ends_at: lotEnd(d.ends, l.lot_number as number) }).eq("id", l.id);
      }
      return NextResponse.json({ ok: true });
    }

    case "go_live": {
      const no = officerOnly();
      if (no) return no;
      if (auction!.status !== "draft") return err("This auction is already live.");
      if (Date.parse(auction!.ends_at) <= Date.now()) return err("The end time has passed. Change the dates first.");
      // No lots needed yet: going live is what lets members list theirs before bidding opens.
      if (!(await refreshCardsReady(club.id))) return err("Your club's Stripe account isn't ready to take cards. Finish setting it up in Club HQ.");
      const { error } = await supabaseAdmin.from("auctions").update({ status: "live", updated_at: now }).eq("id", auction!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "cancel": {
      const no = officerOnly();
      if (no) return no;
      const { count } = await supabaseAdmin
        .from("auction_bids")
        .select("id", { count: "exact", head: true })
        .eq("auction_id", auction!.id);
      if (count) return err("People have already bid, so this auction can't be cancelled.");
      const { error } = await supabaseAdmin.from("auctions").update({ status: "cancelled", updated_at: now }).eq("id", auction!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "add_lot": {
      if (await isTeen(user.id)) return err(TEEN_AUCTIONS, 403);
      if (!viewer.isMember) return err("Join the club to sell in its auctions.", 403);
      if (!notStarted()) return err("This auction has started, so new lots can't be added.");
      const limited = await limit("forumPost", req, user.id);
      if (limited) return limited;
      const title = clean(b.title, 120);
      if (!title) return err("Give the lot a title, like \"6 Endler's livebearers\".");
      const photos = ownPhotoUrls(b.photos);
      if (photos === null) return err("Those photos didn't upload right. Try adding them again.");
      const qty = Math.round(Number(b.quantity ?? 1));
      const start = Math.round(Number(b.startingBidCents ?? 100));
      if (!Number.isFinite(qty) || qty < 1 || qty > 1000) return err("Quantity should be between 1 and 1,000.");
      if (!Number.isFinite(start) || start < 0 || start > 10_000_000) return err("Enter a starting bid in dollars.");
      const { count: mine } = await supabaseAdmin
        .from("auction_lots")
        .select("id", { count: "exact", head: true })
        .eq("auction_id", auction!.id)
        .eq("seller_id", user.id)
        .neq("status", "withdrawn");
      if ((mine ?? 0) >= MAX_LOTS_PER_SELLER) return err(`Each seller can list up to ${MAX_LOTS_PER_SELLER} lots in one auction.`);
      let speciesId: string | null = null;
      if (b.speciesId) {
        const { data: sp } = await supabaseAdmin.from("species").select("id").eq("id", b.speciesId).maybeSingle();
        speciesId = (sp?.id as string | undefined) ?? null;
      }
      // Next lot number. The unique (auction, number) rule catches a race; try again once.
      for (let attempt = 0; attempt < 2; attempt++) {
        const { data: last } = await supabaseAdmin
          .from("auction_lots")
          .select("lot_number")
          .eq("auction_id", auction!.id)
          .order("lot_number", { ascending: false })
          .limit(1)
          .maybeSingle();
        const n = ((last?.lot_number as number | undefined) ?? 0) + 1;
        const { data, error } = await supabaseAdmin
          .from("auction_lots")
          .insert({
            auction_id: auction!.id,
            club_id: club.id,
            seller_id: user.id,
            lot_number: n,
            title,
            description: clean(b.description, 2000),
            species_id: speciesId,
            quantity: qty,
            photos,
            starting_bid_cents: start,
            ends_at: lotEnd(auction!.ends_at, n),
          })
          .select("id, lot_number")
          .single();
        if (!error && data) return NextResponse.json({ ok: true, id: data.id, lotNumber: data.lot_number });
        if (error && !/duplicate|unique/i.test(error.message)) return err(error.message, 500);
      }
      return err("Too many lots were added at once. Try again.", 409);
    }

    case "withdraw_lot": {
      if (!viewer.isOfficer && lot!.seller_id !== user.id) return err("You can only take down your own lots.", 403);
      // Sellers can't back out once someone has bid. Officers can still pull a lot that shouldn't be there.
      if (lot!.bid_count > 0 && !viewer.isOfficer) return err("Someone has bid on this lot, so it can't be taken down. Ask an officer.");
      const down = await takeDownLot(lot!.id, !viewer.isOfficer);
      if (!down.ok) return err(down.error, 409);
      return NextResponse.json({ ok: true });
    }

    case "mark_paid": {
      const no = officerOnly();
      if (no) return no;
      const paid = ["unpaid", "void"].includes(b.paid ?? "") ? b.paid : null;
      if (!paid) return err("Pick unpaid or void.");
      const { data: cur } = await supabaseAdmin.from("auction_results").select("paid_status").eq("lot_id", lot!.id).maybeSingle();
      if (cur?.paid_status === "paid_card") return err("This lot was paid by card. Refunds are done from your club's Stripe.");
      const { error } = await supabaseAdmin
        .from("auction_results")
        .update({
          paid_status: paid,
          paid_at: null,
          // Un-voiding gives the winner another 48 hours.
          ...(paid === "unpaid" ? { pay_by: new Date(Date.now() + 48 * 3600 * 1000).toISOString() } : {}),
        })
        .eq("lot_id", lot!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    default:
      return err("Unknown action.");
  }
}

/** Species lookup for the add-a-lot form: GET /api/auctions?species=apisto */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("species") ?? "").trim().slice(0, 40);
  if (q.length < 2) return NextResponse.json({ species: [] });
  const safe = q.replace(/[%_,()]/g, " ");
  const { data } = await supabaseAdmin
    .from("species")
    .select("id, common_name, scientific_name")
    .or(`common_name.ilike.%${safe}%,scientific_name.ilike.%${safe}%`)
    .order("common_name")
    .limit(8);
  return NextResponse.json({ species: data ?? [] });
}
