import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { emailLayout, sendEmail } from "@/lib/email";
import { stripe } from "@/lib/stripe/server";
import { formatDollars } from "@/lib/certificates/prints";

export const dynamic = "force-dynamic";

async function isAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  return Boolean(me?.is_admin);
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Admin only.
 *   POST { id, action: "shipped", tracking? }  marks a paid order shipped and emails the buyer
 *   POST { id, action: "refund" }              refunds the full payment in Stripe and emails the buyer
 */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Admins only." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { id?: string; action?: string; tracking?: string };
  if (!body.id || (body.action !== "shipped" && body.action !== "refund")) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  if (body.action === "refund") {
    const { data: o } = await supabaseAdmin
      .from("certificate_print_orders")
      .select("status, stripe_session_id, stripe_payment_intent, email, edition, course_title, recipient_name, amount_cents")
      .eq("id", body.id)
      .maybeSingle();
    if (!o || (o.status !== "paid" && o.status !== "shipped") || (!o.stripe_session_id && !o.stripe_payment_intent)) {
      return NextResponse.json({ error: "Only paid or shipped orders can be refunded." }, { status: 409 });
    }
    try {
      let pi = (o.stripe_payment_intent as string | null) ?? null;
      if (!pi) {
        const session = await stripe.checkout.sessions.retrieve(o.stripe_session_id as string);
        pi = (typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id) ?? null;
      }
      if (!pi) throw new Error("No payment found for this order in Stripe.");
      await stripe.refunds.create({ payment_intent: pi, reason: "requested_by_customer" });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Stripe refund failed.";
      return NextResponse.json({ error: msg }, { status: 502 });
    }
    await supabaseAdmin
      .from("certificate_print_orders")
      .update({ status: "refunded", refunded_at: new Date().toISOString() })
      .eq("id", body.id);
    if (o.email) {
      const what = o.edition === "framed" ? "framed certificate" : "printed certificate";
      await sendEmail({
        to: o.email,
        kind: "cert_print_refund",
        subject: `Your ${what} order was refunded`,
        html: emailLayout({
          title: "Your refund is on its way",
          intro: `We refunded ${formatDollars(o.amount_cents as number)} for the ${esc((o.course_title as string) ?? "")} ${what} for <strong>${esc(o.recipient_name as string)}</strong>. It usually shows on your card in 5 to 10 days. Your certificate itself is unchanged.`,
        }),
      });
    }
    return NextResponse.json({ ok: true });
  }

  const tracking = (body.tracking ?? "").trim().slice(0, 120) || null;
  const { data: order, error } = await supabaseAdmin
    .from("certificate_print_orders")
    .update({ status: "shipped", shipped_at: new Date().toISOString(), tracking })
    .eq("id", body.id)
    .eq("status", "paid")
    .select("email, edition, course_title, recipient_name")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!order) return NextResponse.json({ error: "That order isn't waiting to ship." }, { status: 409 });

  if (order.email) {
    const what = order.edition === "framed" ? "framed certificate" : "certificate";
    await sendEmail({
      to: order.email,
      kind: "cert_print_shipped",
      subject: `Your ${what} has shipped`,
      html: emailLayout({
        title: `Your ${what} is on the way`,
        intro: `The ${esc(order.course_title ?? "")} ${what} for <strong>${esc(order.recipient_name)}</strong> is in the mail.${
          tracking ? ` Tracking: <strong>${esc(tracking)}</strong>.` : ""
        } Thanks for supporting Underground Aquarium.`,
      }),
    });
  }
  return NextResponse.json({ ok: true });
}
