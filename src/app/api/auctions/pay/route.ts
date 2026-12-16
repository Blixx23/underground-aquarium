import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe/server";
import { ourFeeCents } from "@/lib/auctions/shared";

/**
 * A winner pays for everything they won in one auction, in one card checkout on the
 * club's own Stripe account. Underground Aquarium's fee (saved on the auction) comes off
 * as Stripe's application fee. Body: { auctionId }  ->  { url }
 */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { auctionId } = (await req.json().catch(() => ({}))) as { auctionId?: string };

  const { data: auction } = await supabaseAdmin
    .from("auctions")
    .select("id, slug, title, club_id, platform_fee_bps")
    .eq("id", auctionId ?? "")
    .maybeSingle();
  if (!auction) return NextResponse.json({ error: "That auction is gone." }, { status: 404 });
  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("id, slug, name, stripe_standard_account_id, cards_ready")
    .eq("id", auction.club_id)
    .maybeSingle();
  if (!club?.stripe_standard_account_id || !club.cards_ready) {
    return NextResponse.json({ error: "This club can't take card payments right now. Let an officer know." }, { status: 409 });
  }

  const { data: owed } = await supabaseAdmin
    .from("auction_results")
    .select("lot_id, price_cents, pay_by")
    .eq("auction_id", auction.id)
    .eq("winner_id", user.id)
    .eq("paid_status", "unpaid");
  const due = (owed ?? []).filter((r) => !r.pay_by || Date.parse(r.pay_by as string) > Date.now());
  if (!due.length) return NextResponse.json({ error: "Nothing left to pay in this auction." }, { status: 409 });

  const { data: lots } = await supabaseAdmin
    .from("auction_lots")
    .select("id, lot_number, title")
    .in("id", due.map((d) => d.lot_id as string));
  const byId = new Map((lots ?? []).map((l) => [l.id as string, l]));
  const total = due.reduce((n, d) => n + (d.price_cents as number), 0);
  const feeBps = (auction.platform_fee_bps as number) ?? 0;
  // One fee for the club: 8% total, card processing included. Stripe takes its part from the
  // club, so ours is what is left of the 8%.
  const fee = ourFeeCents(total, feeBps);

  const origin = req.headers.get("origin") ?? new URL(req.url).origin;
  const page = `${origin}/c/${club.slug}/auctions/${auction.slug}`;
  try {
    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: due.map((d) => {
          const l = byId.get(d.lot_id as string);
          return {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: d.price_cents as number,
              product_data: { name: `Lot ${l?.lot_number ?? ""}: ${(l?.title as string | undefined) ?? "Auction lot"}`.slice(0, 120) },
            },
          };
        }),
        payment_intent_data: {
          ...(fee > 0 ? { application_fee_amount: fee } : {}),
          description: `${club.name} auction: ${auction.title}`.slice(0, 200),
          metadata: { kind: "auction", auction_id: auction.id as string },
        },
        customer_email: user.email ?? undefined,
        metadata: {
          kind: "auction",
          auction_id: auction.id as string,
          winner_id: user.id,
          // Stripe caps a note at 500 characters; past that, the saved session id finds the lots.
          lot_ids: (() => {
            const ids = due.map((d) => d.lot_id as string).join(",");
            return ids.length <= 480 ? ids : "";
          })(),
          fee_bps: String(feeBps),
          app_fee: String(fee),
          total: String(total),
        },
        success_url: `${page}?paid={CHECKOUT_SESSION_ID}`,
        cancel_url: page,
      },
      { stripeAccount: club.stripe_standard_account_id as string }
    );
    await supabaseAdmin
      .from("auction_results")
      .update({ checkout_session_id: session.id })
      .in("lot_id", due.map((d) => d.lot_id as string));
    return NextResponse.json({ url: session.url });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Couldn't start checkout.";
    console.error("[auction pay]", message);
    return NextResponse.json({ error: "Couldn't start checkout. Try again in a minute." }, { status: 500 });
  }
}
