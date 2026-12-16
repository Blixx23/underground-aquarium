import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { emailLayout, emailStats, sendEmail } from "@/lib/email";
import { stripe } from "@/lib/stripe/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PLATFORM_FEE_PERCENT } from "@/lib/config";
import { SUPPORT_EMAIL } from "@/lib/email/provider";
import { PRINT_EDITIONS, formatDollars, type PrintEdition } from "@/lib/certificates/prints";
import { confirmAuctionCheckout, refreshCardsReady } from "@/lib/auctions/payments";
import { recordDuesSession } from "@/lib/clubs/dues";

type ShippingDetails = {
  name?: string | null;
  address?: {
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
  } | null;
};

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  // Two Stripe destinations post here: one for our own account, and one for events on
  // connected accounts (clubs' own Stripe: auction and dues payments, account status).
  // Each has its own signing secret, so try both.
  let event: Stripe.Event;
  try {
    try {
      event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!);
    } catch (first) {
      const connectSecret = process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
      if (!connectSecret) throw first;
      event = stripe.webhooks.constructEvent(body, signature, connectSecret);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    console.error("Webhook signature check failed:", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // A connected account changed — keep our payout-readiness flag in sync, for
  // BOTH sellers (stores) and clubs. Fires when onboarding finishes
  // (enabled = true) or if Stripe later restricts the account (enabled = false).
  if (event.type === "account.updated") {
    const account = event.data.object as Stripe.Account;
    const enabled = Boolean(
      account.details_submitted && account.payouts_enabled
    );

    const { error: storeErr } = await supabaseAdmin
      .from("stores")
      .update({ payouts_enabled: enabled })
      .eq("stripe_account_id", account.id);
    if (storeErr) {
      console.error("Failed to update store payouts_enabled:", storeErr.message);
    }

    const { error: clubErr } = await supabaseAdmin
      .from("clubs")
      .update({ payouts_enabled: enabled })
      .eq("stripe_account_id", account.id);
    if (clubErr) {
      console.error("Failed to update club payouts_enabled:", clubErr.message);
    }

    // A club's own auction account (Standard): can it take cards now?
    const { data: auctionClub } = await supabaseAdmin
      .from("clubs")
      .select("id")
      .eq("stripe_standard_account_id", account.id)
      .maybeSingle();
    if (auctionClub) await refreshCardsReady(auctionClub.id as string);

    console.log(`Account ${account.id} payouts_enabled -> ${enabled}`);
    return NextResponse.json({ received: true });
  }

  // A refund made in the Stripe dashboard (not with the Refund button on the
  // orders page) still marks a printed-certificate order refunded.
  if (event.type === "charge.refunded") {
    const charge = event.data.object as Stripe.Charge;
    const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    if (pi && charge.refunded) {
      await supabaseAdmin
        .from("certificate_print_orders")
        .update({ status: "refunded", refunded_at: new Date().toISOString() })
        .eq("stripe_payment_intent", pi)
        .in("status", ["paid", "shipped"]);
    }
    return NextResponse.json({ received: true });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;

    // --- Club auction winnings (paid on the club's own account) ---
    if (session.metadata?.kind === "auction") {
      if (event.account) await confirmAuctionCheckout(session.id, event.account);
      return NextResponse.json({ received: true });
    }

    // --- Club membership dues ---
    if (session.metadata?.type === "club_dues") {
      const r = await recordDuesSession(session);
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: 500 });
      return NextResponse.json({ received: true });
    }

    // --- Printed certificate ---
    if (session.metadata?.type === "cert_print") {
      await handleCertPrint(session);
      return NextResponse.json({ received: true });
    }
  }

  return NextResponse.json({ received: true });
}

const escHtml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * A printed certificate was paid for: mark the order paid with where to ship
 * it, then email the buyer a receipt and the support inbox a packing note.
 * Safe if Stripe sends the event twice: only a pending order is updated.
 */
async function handleCertPrint(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.orderId;
  if (!orderId) return;
  const ship =
    (session as unknown as { collected_information?: { shipping_details?: ShippingDetails | null } | null })
      .collected_information?.shipping_details ??
    (session as unknown as { shipping_details?: ShippingDetails | null }).shipping_details ??
    null;
  const email = session.customer_details?.email ?? session.customer_email ?? null;

  const { data: order, error } = await supabaseAdmin
    .from("certificate_print_orders")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      stripe_session_id: session.id,
      stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null,
      email,
      ship_name: ship?.name ?? session.customer_details?.name ?? null,
      ship_line1: ship?.address?.line1 ?? null,
      ship_line2: ship?.address?.line2 ?? null,
      ship_city: ship?.address?.city ?? null,
      ship_state: ship?.address?.state ?? null,
      ship_postal: ship?.address?.postal_code ?? null,
      ship_country: ship?.address?.country ?? null,
    })
    .eq("id", orderId)
    .eq("status", "pending")
    .select("id, recipient_name, course_title, edition, amount_cents, certificate_code")
    .maybeSingle();
  if (error) {
    console.error("cert print order update failed", error.message);
    return;
  }
  if (!order) return; // already handled

  const ed = PRINT_EDITIONS[order.edition as PrintEdition];
  const what = order.edition === "framed" ? "framed certificate" : "printed certificate";
  const addr = [ship?.name, ship?.address?.line1, ship?.address?.line2, [ship?.address?.city, ship?.address?.state, ship?.address?.postal_code].filter(Boolean).join(" ")]
    .filter(Boolean)
    .map((l) => escHtml(String(l)))
    .join("<br>");

  if (email) {
    await sendEmail({
      to: email,
      kind: "cert_print_receipt",
      subject: `Your ${what} is on its way to the printer`,
      html: emailLayout({
        title: "Thanks for your order",
        intro: `Your ${escHtml(order.course_title ?? "certificate")} ${what} for <strong>${escHtml(order.recipient_name)}</strong> is in the print queue. We'll email you when it ships.`,
        bodyHtml: emailStats([
          ["Item", ed?.label ?? what],
          ["Total", `${formatDollars(order.amount_cents)} (shipping included)`],
          ["Certificate", order.certificate_code],
        ]) + (addr ? `<p style="margin:16px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#33475b;">Shipping to:<br>${addr}</p>` : ""),
      }),
    });
  }

  await sendEmail({
    to: SUPPORT_EMAIL,
    kind: "cert_print_admin",
    ignorePause: true,
    subject: `New ${what} order: ${order.recipient_name}`,
    html: emailLayout({
      title: `New ${what} order`,
      intro: `${formatDollars(order.amount_cents)} paid. Print and ship from Admin, Certificate orders.`,
      bodyHtml: emailStats([
        ["Name to print", escHtml(order.recipient_name)],
        ["Course", escHtml(order.course_title ?? "")],
        ["Edition", ed?.label ?? order.edition],
        ["Certificate", order.certificate_code],
      ]) + (addr ? `<p style="margin:16px 0 0;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6;color:#33475b;">${addr}</p>` : ""),
      cta: { label: "Open certificate orders", url: "https://www.undergroundaquarium.com/admin/certificate-orders" },
    }),
  });
}
