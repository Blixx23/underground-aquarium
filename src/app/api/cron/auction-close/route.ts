import { NextResponse } from "next/server";
import { cronAuthorised } from "@/lib/email/cronAuth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { money } from "@/lib/auctions/core";
import { confirmAuctionCheckout } from "@/lib/auctions/payments";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Every minute:
 *  1. close lots whose time is up (the database picks winners) and tell winners and sellers
 *  2. check with Stripe on checkouts that started but haven't shown as paid
 *  3. remind winners with about a day left to pay
 *  4. void wins not paid in 48 hours, and tell the winner, seller and officers
 */
export async function GET(req: Request) {
  if (!cronAuthorised(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const startedAt = new Date().toISOString();
  const { data: closed, error } = await supabaseAdmin.rpc("close_ended_auction_lots");
  if (error) {
    console.error("[auction close]", error.message);
    return NextResponse.json({ ran: false, error: error.message }, { status: 500 });
  }
  const followUp = await paymentFollowUp();
  if (!closed) return NextResponse.json({ ran: true, closed: 0, ...followUp });

  // Results written by this run.
  const { data: results } = await supabaseAdmin
    .from("auction_results")
    .select("lot_id, auction_id, club_id, winner_id, seller_id, price_cents")
    .gte("created_at", new Date(Date.parse(startedAt) - 5000).toISOString());
  const lotIds = (results ?? []).map((r) => r.lot_id as string);
  if (lotIds.length) {
    const [{ data: lots }, { data: aucs }, { data: clubs }] = await Promise.all([
      supabaseAdmin.from("auction_lots").select("id, title").in("id", lotIds),
      supabaseAdmin.from("auctions").select("id, slug").in("id", Array.from(new Set((results ?? []).map((r) => r.auction_id as string)))),
      supabaseAdmin.from("clubs").select("id, slug, name").in("id", Array.from(new Set((results ?? []).map((r) => r.club_id as string)))),
    ]);
    const title = new Map((lots ?? []).map((l) => [l.id as string, l.title as string]));
    const aSlug = new Map((aucs ?? []).map((a) => [a.id as string, a.slug as string]));
    const club = new Map((clubs ?? []).map((c) => [c.id as string, c as { slug: string; name: string }]));
    const rows = [];
    for (const r of results ?? []) {
      const c = club.get(r.club_id as string);
      const link = `/c/${c?.slug ?? ""}/auctions/${aSlug.get(r.auction_id as string) ?? ""}`;
      const t = title.get(r.lot_id as string) ?? "your lot";
      if (r.winner_id) {
        rows.push({
          user_id: r.winner_id,
          type: "auction_won",
          title: `You won ${t} for ${money(r.price_cents as number)}`,
          body: `Pay by card within 48 hours on the auction page, then pick up as ${c?.name ?? "the club"} explains.`,
          link,
        });
      }
      if (r.seller_id) {
        rows.push({
          user_id: r.seller_id,
          type: "auction_sold",
          title: `${t} sold for ${money(r.price_cents as number)}`,
          body: `In ${c?.name ?? "your club"}'s auction.`,
          link,
        });
      }
    }
    if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
  }
  return NextResponse.json({ ran: true, closed, ...followUp });
}

async function paymentFollowUp() {
  const now = Date.now();
  let confirmed = 0;
  let reminded = 0;
  let voided = 0;

  // 2. Checkouts started but not marked paid: ask Stripe (covers a missed webhook).
  const { data: pending } = await supabaseAdmin
    .from("auction_results")
    .select("checkout_session_id, club_id")
    .eq("paid_status", "unpaid")
    .not("checkout_session_id", "is", null)
    .limit(25);
  const sessions = new Map<string, string>();
  for (const p of pending ?? []) sessions.set(p.checkout_session_id as string, p.club_id as string);
  if (sessions.size) {
    const { data: accts } = await supabaseAdmin
      .from("clubs")
      .select("id, stripe_standard_account_id")
      .in("id", Array.from(new Set(sessions.values())));
    const acct = new Map((accts ?? []).map((a) => [a.id as string, a.stripe_standard_account_id as string | null]));
    for (const [sid, clubId] of sessions) {
      const a = acct.get(clubId);
      if (a) confirmed += await confirmAuctionCheckout(sid, a);
    }
  }

  // 3. About a day left: one reminder (the job runs each minute, so this one-minute window hits once).
  const from = new Date(now + 24 * 3600 * 1000 - 60 * 1000).toISOString();
  const to = new Date(now + 24 * 3600 * 1000).toISOString();
  const { data: soon } = await supabaseAdmin
    .from("auction_results")
    .select("lot_id, auction_id, winner_id, price_cents")
    .eq("paid_status", "unpaid")
    .gte("pay_by", from)
    .lt("pay_by", to);

  // 4. Past the deadline: void.
  const { data: late } = await supabaseAdmin
    .from("auction_results")
    .select("lot_id, auction_id, club_id, winner_id, seller_id, price_cents")
    .eq("paid_status", "unpaid")
    .lt("pay_by", new Date(now).toISOString())
    .limit(200);

  const lotIds = [...(soon ?? []), ...(late ?? [])].map((r) => r.lot_id as string);
  if (!lotIds.length) return { confirmed, reminded, voided };
  const auctionIds = Array.from(new Set([...(soon ?? []), ...(late ?? [])].map((r) => r.auction_id as string)));
  const [{ data: lots }, { data: aucs }] = await Promise.all([
    supabaseAdmin.from("auction_lots").select("id, title").in("id", lotIds),
    supabaseAdmin.from("auctions").select("id, slug, club_id, title").in("id", auctionIds),
  ]);
  const { data: clubs } = await supabaseAdmin
    .from("clubs")
    .select("id, slug")
    .in("id", Array.from(new Set((aucs ?? []).map((a) => a.club_id as string))));
  const title = new Map((lots ?? []).map((l) => [l.id as string, l.title as string]));
  const auc = new Map((aucs ?? []).map((a) => [a.id as string, a]));
  const clubSlug = new Map((clubs ?? []).map((c) => [c.id as string, c.slug as string]));
  const linkFor = (auctionId: string) => {
    const a = auc.get(auctionId);
    return `/c/${clubSlug.get((a?.club_id as string) ?? "") ?? ""}/auctions/${(a?.slug as string) ?? ""}`;
  };

  const notes: Record<string, unknown>[] = [];
  for (const r of soon ?? []) {
    notes.push({
      user_id: r.winner_id,
      type: "auction_won",
      title: `About a day left to pay for ${title.get(r.lot_id as string) ?? "your lot"}`,
      body: `${money(r.price_cents as number)}. Pay by card on the auction page or the win is cancelled.`,
      link: linkFor(r.auction_id as string),
    });
    reminded++;
  }

  if (late?.length) {
    const { data: done } = await supabaseAdmin
      .from("auction_results")
      .update({ paid_status: "void" })
      .in("lot_id", late.map((r) => r.lot_id as string))
      .eq("paid_status", "unpaid")
      .select("lot_id");
    const voidedIds = new Set((done ?? []).map((d) => d.lot_id as string));
    voided = voidedIds.size;
    const officersByClub = new Map<string, string[]>();
    for (const r of late) {
      if (!voidedIds.has(r.lot_id as string)) continue;
      const t = title.get(r.lot_id as string) ?? "a lot";
      const link = linkFor(r.auction_id as string);
      if (r.winner_id) {
        notes.push({
          user_id: r.winner_id,
          type: "auction_won",
          title: `Your win on ${t} was cancelled`,
          body: "It wasn't paid within 48 hours. Talk to a club officer if this is a mistake.",
          link,
        });
      }
      if (r.seller_id) {
        notes.push({
          user_id: r.seller_id,
          type: "auction_sold",
          title: `The winner didn't pay for ${t}`,
          body: "The sale was cancelled. A club officer can sort out what happens next.",
          link,
        });
      }
      const clubId = r.club_id as string;
      if (!officersByClub.has(clubId)) {
        const { data: off } = await supabaseAdmin
          .from("club_members")
          .select("user_id")
          .eq("club_id", clubId)
          .eq("status", "active")
          .in("role", ["owner", "admin", "officer"]);
        officersByClub.set(clubId, (off ?? []).map((o) => o.user_id as string));
      }
      for (const uid of officersByClub.get(clubId) ?? []) {
        if (uid === r.seller_id) continue;
        notes.push({
          user_id: uid,
          type: "auction_sold",
          title: `Unpaid win cancelled: ${t}`,
          body: `${money(r.price_cents as number)} wasn't paid in 48 hours. See Manage on the auction.`,
          link: `${link}/manage`,
        });
      }
    }
  }
  if (notes.length) await supabaseAdmin.from("notifications").insert(notes);
  return { confirmed, reminded, voided };
}
