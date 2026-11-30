import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe/server";
import { PRINT_EDITIONS, canOrderPrint, type PrintEdition } from "@/lib/certificates/prints";

export const dynamic = "force-dynamic";

const SITE = "https://www.undergroundaquarium.com";

/**
 * POST /api/certificates/print-checkout { courseId, edition }
 *
 * Starts a Stripe Checkout for a printed (or framed) copy of the member's own
 * certificate. The order row is created first as "pending"; the Stripe webhook
 * marks it paid with the shipping address. Only a valid certificate the member
 * already holds can be ordered, and the printed name is copied from it, so what
 * gets printed always matches the registry.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { courseId?: string; edition?: string };
  const edition = body.edition as PrintEdition;
  if (!body.courseId || !(edition in PRINT_EDITIONS)) {
    return NextResponse.json({ error: "Pick printed or framed." }, { status: 400 });
  }

  const { data: course } = await supabaseAdmin.from("courses").select("id, slug, title").eq("id", body.courseId).maybeSingle();
  if (!course || !canOrderPrint(course.slug as string)) {
    return NextResponse.json({ error: "Printed copies aren't available for this certificate." }, { status: 400 });
  }

  const { data: cert } = await supabaseAdmin
    .from("society_certificates")
    .select("id, code, recipient_name, title, status")
    .eq("user_id", user.id)
    .eq("kind", "course")
    .eq("course_id", course.id)
    .maybeSingle();
  if (!cert || cert.status !== "valid") {
    return NextResponse.json({ error: "Open your certificate first, then order a printed copy." }, { status: 400 });
  }

  const ed = PRINT_EDITIONS[edition];
  const { data: order, error: orderErr } = await supabaseAdmin
    .from("certificate_print_orders")
    .insert({
      user_id: user.id,
      certificate_id: cert.id,
      certificate_code: cert.code,
      recipient_name: cert.recipient_name,
      course_title: cert.title ?? course.title,
      edition,
      amount_cents: ed.cents,
      email: user.email ?? null,
    })
    .select("id")
    .single();
  if (orderErr || !order) {
    console.error("print order insert failed", orderErr);
    return NextResponse.json({ error: "Couldn't start your order. Try again." }, { status: 500 });
  }

  const back = `${SITE}/courses/${course.slug}/certificate`;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: user.email ?? undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: ed.cents,
            product_data: {
              name: ed.stripeName,
              description: `For ${cert.recipient_name} · ${cert.code} · shipping included`,
            },
          },
        },
      ],
      shipping_address_collection: { allowed_countries: ["US"] },
      metadata: { type: "cert_print", orderId: order.id as string, userId: user.id },
      // A public page (no sign-in needed): from the app, checkout opens in Safari, which may not be signed in.
      success_url: `${SITE}/certificate-print/thanks`,
      cancel_url: back,
    });
    await supabaseAdmin.from("certificate_print_orders").update({ stripe_session_id: session.id }).eq("id", order.id);
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("print checkout failed", e);
    await supabaseAdmin.from("certificate_print_orders").update({ status: "canceled" }).eq("id", order.id);
    return NextResponse.json({ error: "Couldn't open checkout. Try again in a moment." }, { status: 500 });
  }
}
