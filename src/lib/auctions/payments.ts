import type Stripe from "stripe";
import { stripe } from "@/lib/stripe/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLUB_AUCTION_TERMS_VERSION } from "./shared";

/** Has the club agreed to the current Club Auction Terms? */
export async function clubAcceptedTerms(clubId: string): Promise<{ at: string } | null> {
  const { data } = await supabaseAdmin
    .from("club_terms_acceptances")
    .select("accepted_at")
    .eq("club_id", clubId)
    .eq("terms", "club_auctions")
    .eq("version", CLUB_AUCTION_TERMS_VERSION)
    .maybeSingle();
  return data ? { at: data.accepted_at as string } : null;
}

/**
 * Card payments for online club auctions. Direct charges on the club's own Stripe account
 * (Standard): the club is the seller and handles refunds and chargebacks; Underground
 * Aquarium's fee comes off each payment as Stripe's application fee.
 *
 * Payment is confirmed by asking Stripe directly (when the winner comes back from checkout,
 * from the every-minute job, and from the webhook if it hears about it first), so a missed
 * webhook can never leave a paid lot marked unpaid.
 */

/** Has the club finished Stripe's sign-up, even if Stripe is still reviewing it? */
export async function stripeDetailsSubmitted(clubId: string): Promise<boolean> {
  const { data: club } = await supabaseAdmin.from("clubs").select("stripe_standard_account_id").eq("id", clubId).maybeSingle();
  const acct = club?.stripe_standard_account_id as string | null | undefined;
  if (!acct) return false;
  try {
    return !!(await stripe.accounts.retrieve(acct)).details_submitted;
  } catch {
    return false;
  }
}

/** Ask Stripe whether the club can take cards, and save it. Earns Verified the first time. */
export async function refreshCardsReady(clubId: string): Promise<boolean> {
  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("stripe_standard_account_id, cards_ready, verified_at")
    .eq("id", clubId)
    .maybeSingle();
  const acct = club?.stripe_standard_account_id as string | null | undefined;
  if (!acct) return false;
  let ready = false;
  try {
    const account = await stripe.accounts.retrieve(acct);
    ready = !!account.charges_enabled;
  } catch (e) {
    console.error("[cards ready]", e instanceof Error ? e.message : e);
    return !!club?.cards_ready;
  }
  if (ready !== !!club?.cards_ready || (ready && !club?.verified_at)) {
    await supabaseAdmin
      .from("clubs")
      .update({
        cards_ready: ready,
        ...(ready && !club?.verified_at ? { verified_at: new Date().toISOString(), verified_via: "stripe" } : {}),
      })
      .eq("id", clubId);
  }
  return ready;
}

/**
 * Mark the lots in a paid checkout as paid by card. Safe to call more than once.
 * Returns how many lots it marked.
 */
export async function confirmAuctionCheckout(sessionId: string, accountId: string): Promise<number> {
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, {}, { stripeAccount: accountId });
  } catch (e) {
    console.error("[auction checkout]", e instanceof Error ? e.message : e);
    return 0;
  }
  if (session.metadata?.kind !== "auction" || session.payment_status !== "paid") return 0;
  const lotIds = (session.metadata.lot_ids ?? "").split(",").filter(Boolean);
  const winner = session.metadata.winner_id;
  // Our fee for the whole checkout, shared across its lots by price.
  const appFee = Number(session.metadata.app_fee ?? 0) || 0;
  const total = Number(session.metadata.total ?? 0) || 0;
  if (!winner) return 0;
  const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;

  let q = supabaseAdmin.from("auction_results").select("lot_id, price_cents, paid_status").eq("winner_id", winner);
  q = lotIds.length ? q.in("lot_id", lotIds) : q.eq("checkout_session_id", session.id);
  const { data: rows } = await q;
  let n = 0;
  const now = new Date().toISOString();
  for (const r of rows ?? []) {
    if (r.paid_status === "paid_card") continue;
    // Paid even if it had been voided after the deadline: the money arrived, so it counts.
    const { error } = await supabaseAdmin
      .from("auction_results")
      .update({
        paid_status: "paid_card",
        paid_at: now,
        stripe_payment_intent: pi,
        checkout_session_id: session.id,
        platform_fee_cents: total > 0 ? Math.round((appFee * (r.price_cents as number)) / total) : 0,
      })
      .eq("lot_id", r.lot_id);
    if (!error) n++;
  }
  return n;
}
