import { NextResponse } from "next/server";
import { cronAuthorised } from "@/lib/email/cronAuth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { money } from "@/lib/auctions/core";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Every minute: close lots whose time is up (the database picks winners), then tell
 * each winner and seller. Runs whether or not anyone has the auction open.
 */
export async function GET(req: Request) {
  if (!cronAuthorised(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const startedAt = new Date().toISOString();
  const { data: closed, error } = await supabaseAdmin.rpc("close_ended_auction_lots");
  if (error) {
    console.error("[auction close]", error.message);
    return NextResponse.json({ ran: false, error: error.message }, { status: 500 });
  }
  if (!closed) return NextResponse.json({ ran: true, closed: 0 });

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
          body: `Pay and pick up as ${c?.name ?? "the club"} explains on the auction page.`,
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
  return NextResponse.json({ ran: true, closed });
}
