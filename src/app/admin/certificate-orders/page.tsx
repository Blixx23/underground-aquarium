import type { Metadata } from "next";
import { supabaseAdmin } from "@/lib/supabase/admin";
import CertificateOrdersList, { type PrintOrder } from "./CertificateOrdersList";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Certificate orders" };
export const dynamic = "force-dynamic";

/** Printed and framed certificate orders: print, ship, refund. (The admin layout checks is_admin.) */
export default async function CertificateOrdersPage() {
  await requireAdmin();
  const { data } = await supabaseAdmin
    .from("certificate_print_orders")
    .select(
      "id, recipient_name, course_title, edition, amount_cents, status, certificate_code, email, stripe_payment_intent, ship_name, ship_line1, ship_line2, ship_city, ship_state, ship_postal, tracking, created_at, paid_at, shipped_at, refunded_at"
    )
    .neq("status", "pending")
    .order("paid_at", { ascending: true, nullsFirst: false })
    .limit(300);
  const orders = (data ?? []) as PrintOrder[];
  const revenue = orders
    .filter((o) => o.status === "paid" || o.status === "shipped")
    .reduce((n, o) => n + o.amount_cents, 0);

  return (
    <main className="min-h-screen px-6 pb-20 pt-28">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-3xl text-white">Certificate orders</h1>
        <p className="mt-1 text-sm text-ocean-400">
          Printed ($20) and framed ($50) Foundations Mastery certificates. Print the PDF on the order, ship it, then mark it
          shipped so the buyer gets an email. {orders.length > 0 && <>Total sold so far: ${(revenue / 100).toFixed(0)}.</>}
        </p>
        <div className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4 text-sm text-ocean-200">
          <p className="font-medium text-amber-200">Printing</p>
          <p className="mt-1">
            Load 8.5 x 11 gold foil border certificate paper, landscape. Print the PDF at <strong>Actual size (100%)</strong>,
            not &ldquo;Fit to page,&rdquo; with no margins added. The PDF has no border of its own; the words are sized to sit
            inside the foil border. Run one test on plain paper first and hold it over a foil sheet.
          </p>
        </div>
        <CertificateOrdersList orders={orders} />
      </div>
    </main>
  );
}
