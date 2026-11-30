import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Package, Truck, CheckCircle2, Undo2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your orders", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Order = {
  id: string;
  recipient_name: string;
  course_title: string | null;
  edition: "printed" | "framed";
  amount_cents: number;
  status: "paid" | "shipped" | "refunded" | "canceled";
  certificate_code: string;
  tracking: string | null;
  paid_at: string | null;
  shipped_at: string | null;
  refunded_at: string | null;
};

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

/** A member's printed certificate orders and where each one is. */
export default async function MyOrdersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/my/orders");

  // Row level security limits this to the member's own orders.
  const { data } = await supabase
    .from("certificate_print_orders")
    .select("id, recipient_name, course_title, edition, amount_cents, status, certificate_code, tracking, paid_at, shipped_at, refunded_at")
    .in("status", ["paid", "shipped", "refunded"])
    .order("paid_at", { ascending: false });
  const orders = (data ?? []) as Order[];

  const statusLine = (o: Order) =>
    o.status === "paid"
      ? { Icon: Package, text: "Being printed. We'll email you when it ships.", cls: "text-amber-300" }
      : o.status === "shipped"
        ? { Icon: Truck, text: `Shipped ${day(o.shipped_at)}${o.tracking ? ` · Tracking ${o.tracking}` : ""}`, cls: "text-emerald-300" }
        : { Icon: Undo2, text: `Refunded ${day(o.refunded_at)}`, cls: "text-ocean-400" };

  return (
    <main className="min-h-screen px-6 pb-20 pt-28">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl text-white">Your orders</h1>
        <p className="mt-1 text-ocean-400">Printed and framed certificates you&apos;ve ordered.</p>

        {orders.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-ocean-800/60 py-14 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-ocean-600" />
            <p className="mt-3 text-ocean-300">No orders yet.</p>
          </div>
        ) : (
          <div className="mt-8 space-y-3">
            {orders.map((o) => {
              const s = statusLine(o);
              return (
                <div key={o.id} className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-white">
                      {o.course_title} · {o.edition === "framed" ? "Framed" : "Printed"}
                    </p>
                    <p className="text-sm text-ocean-300">${(o.amount_cents / 100).toFixed(0)}</p>
                  </div>
                  <p className="mt-0.5 text-sm text-ocean-400">
                    For {o.recipient_name} · ordered {day(o.paid_at)} · {o.certificate_code}
                  </p>
                  <p className={`mt-3 inline-flex items-center gap-2 text-sm ${s.cls}`}>
                    <s.Icon className="h-4 w-4" />
                    {s.text}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-8 text-sm text-ocean-500">
          A problem with an order? Email{" "}
          <a href="mailto:support@undergroundaquarium.com" className="text-ocean-300 underline">
            support@undergroundaquarium.com
          </a>{" "}
          and we&apos;ll make it right. <Link href="/profile" className="text-ocean-300 underline">Back to your dashboard</Link>
        </p>
      </div>
    </main>
  );
}
