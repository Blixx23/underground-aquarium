import type Stripe from "stripe";
import { emailLayout, emailStats, sendEmail } from "@/lib/email";
import { stripe } from "@/lib/stripe/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PLATFORM_FEE_PERCENT } from "@/lib/config";
import { syncFamily } from "./family";

/**
 * Record a paid club dues checkout: the ledger row, the member's paid-through date, and the
 * receipt email. Moved here unchanged from the Stripe webhook so the same steps also run when
 * a local club's dues are paid on the club's own Stripe account (confirmed on return).
 * Safe to run more than once for the same checkout.
 */
export async function recordDuesSession(session: Stripe.Checkout.Session): Promise<{ ok: boolean; error?: string }> {
  if (!session.metadata) return { ok: false, error: "Missing checkout details." };
  const clubId = session.metadata.clubId || null;
  const userId = session.metadata.userId || null;
  const memberId = session.metadata.memberId || null;
  const coversMonths =
    parseInt(session.metadata.coversMonths || "12", 10) || 12;

  // Idempotency: if we already recorded this session, do nothing.
  const { data: existingPayment } = await supabaseAdmin
    .from("dues_payments")
    .select("id")
    .eq("stripe_session_id", session.id)
    .maybeSingle();
  if (existingPayment) {
    return { ok: true };
  }

  const amountTotal = session.amount_total ?? 0;
  const feeAmount = Math.round(amountTotal * PLATFORM_FEE_PERCENT);
  const paymentIntent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  // Anchor the renewal date: extend from the member's existing paid_through,
  // never from the payment date, so the renewal anniversary never drifts.
  // A late payer is simply "caught up" to the next anniversary with one
  // payment — they don't gain extra time.
  let existingPaidThrough: string | null = null;
  if (memberId) {
    const { data: memberRow } = await supabaseAdmin
      .from("club_members")
      .select("paid_through")
      .eq("id", memberId)
      .maybeSingle();
    existingPaidThrough = memberRow?.paid_through ?? null;
  } else if (clubId && userId) {
    const { data: memberRow } = await supabaseAdmin
      .from("club_members")
      .select("paid_through")
      .eq("club_id", clubId)
      .eq("user_id", userId)
      .maybeSingle();
    existingPaidThrough = memberRow?.paid_through ?? null;
  }

  const addMonths = (d: Date, months: number) => {
    const out = new Date(d);
    out.setMonth(out.getMonth() + months);
    return out;
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let coversUntil: Date;
  if (!existingPaidThrough) {
    // First payment ever — set the anchor at today + one period.
    coversUntil = addMonths(today, coversMonths);
  } else {
    const anchor = new Date(existingPaidThrough + "T00:00:00");
    if (anchor >= today) {
      // Active (early or on-time): extend one period from current expiry.
      coversUntil = addMonths(anchor, coversMonths);
    } else {
      // Lapsed: roll the anchor forward to the next anniversary just past
      // today. One payment catches them up; the date stays put, no bonus.
      coversUntil = new Date(anchor);
      while (coversUntil <= today) {
        coversUntil = addMonths(coversUntil, coversMonths);
      }
    }
  }
  const coversUntilStr = coversUntil.toISOString().slice(0, 10);

  // A local club's membership type, picked at checkout: put the member on it (and the matching plan).
  const typeFields: Record<string, string> = {};
  const typeId = session.metadata.membershipTypeId;
  if (typeId) {
    const { data: t } = await supabaseAdmin.from("club_membership_types").select("id, period").eq("id", typeId).maybeSingle();
    if (t) {
      typeFields.membership_type_id = t.id as string;
      typeFields.tier = t.period === "lifetime" ? "lifetime" : "individual";
    }
  }

  // Snapshot identity so the ledger survives club/member deletion.
  let clubName: string | null = null;
  if (clubId) {
    const { data: clubRow } = await supabaseAdmin
      .from("clubs")
      .select("name")
      .eq("id", clubId)
      .maybeSingle();
    clubName = clubRow?.name ?? null;
  }
  const payerName = session.customer_details?.name ?? null;
  const payerEmail = session.customer_details?.email ?? null;

  const { error: dpErr } = await supabaseAdmin.from("dues_payments").insert({
    club_id: clubId,
    member_id: memberId,
    user_id: userId,
    amount_cents: amountTotal,
    platform_fee_cents: feeAmount,
    stripe_session_id: session.id,
    stripe_payment_intent: paymentIntent,
    covers_until: coversUntilStr,
    club_name: clubName,
    payer_name: payerName,
    payer_email: payerEmail,
  });
  if (dpErr) {
    console.error("Failed to record dues payment:", dpErr.message);
    return { ok: false, error: dpErr.message };
  }

  // Advance the member's coverage and mark them active.
  if (memberId) {
    await supabaseAdmin
      .from("club_members")
      .update({ status: "active", paid_through: coversUntilStr, ...typeFields })
      .eq("id", memberId);
  } else if (clubId && userId) {
    await supabaseAdmin
      .from("club_members")
      .update({ status: "active", paid_through: coversUntilStr, ...typeFields })
      .eq("club_id", clubId)
      .eq("user_id", userId);
  }

  // Everyone on the payer's family plan gets the same dates. Only for local clubs' own
  // membership types; the Society's older family rows are left exactly as they were.
  if (memberId && typeId) await syncFamily(memberId);

  // Receipt email to the payer. Through the queue, like everything else.
  if (payerEmail) {
    const amountStr = (amountTotal / 100).toFixed(2);
    const coversLabel = new Date(
      coversUntilStr + "T00:00:00"
    ).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    try {
      await sendEmail({
        kind: "dues_receipt",
        to: payerEmail,
        subject: `Your ${clubName ?? "club"} dues receipt`,
        html: emailLayout({
          preheader: `Your ${clubName ?? "club"} dues receipt`,
          title: "Dues receipt",
          intro: `Thanks${payerName ? `, ${payerName}` : ""} — your payment to <strong>${
            clubName ?? "your club"
          }</strong> was received.`,
          bodyHtml: emailStats([
            ["Amount", `$${amountStr}`],
            ["Membership active through", coversLabel],
          ]),
          footerNote: "Keep this email as your receipt.",
        }),
      });
    } catch (e) {
      console.error("Dues receipt email failed:", e);
    }
  }

  console.log(
    `Club dues recorded: club ${clubId}, member ${memberId}, paid through ${coversUntilStr}.`
  );
  return { ok: true };
}

/** A local club's dues, paid on the club's own Stripe: ask Stripe, then record it if paid. */
export async function confirmClubDuesCheckout(sessionId: string, accountId: string): Promise<boolean> {
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId, {}, { stripeAccount: accountId });
    if (session.metadata?.type !== "club_dues" || session.payment_status !== "paid") return false;
    return (await recordDuesSession(session)).ok;
  } catch (e) {
    console.error("[club dues confirm]", e instanceof Error ? e.message : e);
    return false;
  }
}
