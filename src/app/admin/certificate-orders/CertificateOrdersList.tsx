"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check, ExternalLink, FileText, Loader2, Package, Truck, Undo2 } from "lucide-react";

export type PrintOrder = {
  id: string;
  recipient_name: string;
  course_title: string | null;
  edition: "printed" | "framed";
  amount_cents: number;
  status: "paid" | "shipped" | "refunded" | "canceled";
  certificate_code: string;
  email: string | null;
  stripe_payment_intent: string | null;
  ship_name: string | null;
  ship_line1: string | null;
  ship_line2: string | null;
  ship_city: string | null;
  ship_state: string | null;
  ship_postal: string | null;
  tracking: string | null;
  created_at: string;
  paid_at: string | null;
  shipped_at: string | null;
  refunded_at: string | null;
};

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

function address(o: PrintOrder) {
  return [o.ship_name, o.ship_line1, o.ship_line2, [o.ship_city, o.ship_state].filter(Boolean).join(", ") + (o.ship_postal ? ` ${o.ship_postal}` : "")]
    .filter((l) => l && l.trim())
    .join("\n");
}

function OrderCard({ o }: { o: PrintOrder }) {
  const router = useRouter();
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const addr = address(o);

  async function act(action: "shipped" | "refund") {
    if (action === "refund" && !window.confirm(`Refund $${(o.amount_cents / 100).toFixed(0)} to ${o.email ?? "the buyer"}? This can't be undone.`)) return;
    setBusy(action);
    setError(null);
    const res = await fetch("/api/admin/certificate-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: o.id, action, tracking }),
    }).catch(() => null);
    const data = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : { error: "No connection." };
    setBusy(null);
    if (!res?.ok) return setError(data.error ?? "That didn't work.");
    router.refresh();
  }

  return (
    <div className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-ocean-500">Name to print</p>
          <p className="font-display text-2xl text-amber-200">{o.recipient_name}</p>
          <p className="mt-1 text-sm text-ocean-300">
            {o.course_title} · {o.edition === "framed" ? "Framed" : "Printed"} · ${(o.amount_cents / 100).toFixed(0)}
          </p>
          <p className="text-xs text-ocean-500">
            {o.certificate_code} · paid {day(o.paid_at)}
            {o.shipped_at && ` · shipped ${day(o.shipped_at)}`}
            {o.refunded_at && ` · refunded ${day(o.refunded_at)}`}
            {o.email && ` · ${o.email}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
        <a
          href={`/api/admin/certificate-orders/pdf?order=${o.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-ocean-950 hover:bg-amber-300"
        >
          <FileText className="h-4 w-4" /> Print PDF
        </a>
        {o.stripe_payment_intent && (
          <a
            href={`https://dashboard.stripe.com/payments/${o.stripe_payment_intent}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-ocean-400 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Open in Stripe
          </a>
        )}
        </div>
      </div>

      {addr && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl bg-ocean-950/60 p-3">
          <pre className="whitespace-pre-wrap font-sans text-sm text-ocean-100">{addr}</pre>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(addr).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}
            className="shrink-0 text-ocean-400 hover:text-white"
            aria-label="Copy address"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>
      )}

      {o.status === "paid" && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
            placeholder="Tracking number (optional)"
            className="min-w-0 flex-1 rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 py-2 text-sm text-white placeholder:text-ocean-600"
          />
          <button
            type="button"
            onClick={() => act("shipped")}
            disabled={!!busy}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-ocean-950 hover:bg-emerald-400 disabled:opacity-60"
          >
            {busy === "shipped" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />} Mark shipped
          </button>
        </div>
      )}
      {o.status === "shipped" && o.tracking && <p className="mt-3 text-sm text-ocean-300">Tracking: {o.tracking}</p>}

      {(o.status === "paid" || o.status === "shipped") && (
        <button
          type="button"
          onClick={() => act("refund")}
          disabled={!!busy}
          className="mt-3 inline-flex items-center gap-1.5 text-xs text-ocean-500 hover:text-coral-300 disabled:opacity-60"
        >
          {busy === "refund" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Undo2 className="h-3.5 w-3.5" />} Refund
        </button>
      )}
      {error && <p className="mt-2 text-sm text-coral-300">{error}</p>}
    </div>
  );
}

export default function CertificateOrdersList({ orders }: { orders: PrintOrder[] }) {
  const groups: { title: string; items: PrintOrder[] }[] = [
    { title: "To print and ship", items: orders.filter((o) => o.status === "paid") },
    { title: "Shipped", items: orders.filter((o) => o.status === "shipped").reverse() },
    { title: "Refunded", items: orders.filter((o) => o.status === "refunded").reverse() },
  ];
  if (!orders.length) {
    return (
      <div className="mt-10 rounded-2xl border border-dashed border-ocean-800/60 py-16 text-center">
        <Package className="mx-auto h-8 w-8 text-ocean-600" />
        <p className="mt-3 text-ocean-300">No orders yet.</p>
      </div>
    );
  }
  return (
    <div className="mt-8 space-y-10">
      {groups.map((g) =>
        g.items.length ? (
          <section key={g.title}>
            <h2 className="mb-3 font-mono text-[11px] uppercase tracking-[0.22em] text-ocean-500">
              {g.title} ({g.items.length})
            </h2>
            <div className="space-y-3">
              {g.items.map((o) => (
                <OrderCard key={o.id} o={o} />
              ))}
            </div>
          </section>
        ) : null
      )}
    </div>
  );
}
