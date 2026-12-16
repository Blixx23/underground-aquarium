"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play, XCircle } from "lucide-react";
import { money, type Auction } from "@/lib/auctions/shared";

export type ManageLot = {
  id: string;
  number: number;
  title: string;
  seller: string;
  bids: number;
  price: number;
  status: "open" | "sold" | "unsold" | "withdrawn";
  winner: string | null;
  paid: "unpaid" | "paid_card" | "paid_at_club" | "void" | null;
  payBy: string | null;
};
export type SellerTotal = { seller: string; sold: number; total: number };

const CARD = "rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4 sm:p-5";
const INPUT =
  "w-full min-h-[44px] rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";

/** ISO time to the value a datetime-local box wants, in this browser's time zone. */
function toLocal(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function call(payload: Record<string, unknown>) {
  const res = await fetch("/api/auctions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Something went wrong. Try again.");
  return j;
}

export default function ManageAuction({
  auction,
  lots,
  sellerTotals,
}: {
  auction: Auction;
  lots: ManageLot[];
  sellerTotals: SellerTotal[];
}) {
  const router = useRouter();
  const editable = auction.status === "draft" || (auction.status === "live" && Date.now() < Date.parse(auction.starts_at));
  const [f, setF] = useState({
    title: auction.title,
    description: auction.description ?? "",
    rules: auction.rules ?? "",
    pickupArea: auction.pickup_area ?? "",
    startsAt: toLocal(auction.starts_at),
    endsAt: toLocal(auction.ends_at),
    increment: String(auction.bid_increment_cents / 100),
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function run(key: string, payload: Record<string, unknown>) {
    setBusy(key);
    setError(null);
    setSaved(false);
    try {
      await call(payload);
      if (key === "save") setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const live = lots.filter((l) => l.status !== "withdrawn");
  const results = lots.filter((l) => l.status === "sold");

  return (
    <div className="mt-5 space-y-5">
      {error && <p className="rounded-xl bg-coral-500/10 px-3 py-2 text-sm text-coral-300">{error}</p>}

      {(auction.status === "draft" || editable) && (
        <section className={CARD}>
          <div className="flex flex-wrap items-center gap-2">
            {auction.status === "draft" && (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => run("live", { action: "go_live", auctionId: auction.id })}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busy === "live" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Go live
              </button>
            )}
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                if (window.confirm("Cancel this auction? Lots stay listed but nobody can bid.")) run("cancel", { action: "cancel", auctionId: auction.id });
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-coral-500/40 px-4 text-sm text-coral-300 hover:bg-coral-500/10 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" /> Cancel auction
            </button>
          </div>
          {auction.status === "draft" && (
            <p className="mt-2 text-sm text-ocean-400">
              Only officers can see a draft. Tap Go live to open it to your members: they can list lots right away, up
              until bidding opens at the time you set. Go live a few days early so sellers have time to list.
            </p>
          )}
        </section>
      )}

      {editable && (
        <section className={`${CARD} space-y-3`}>
          <h2 className="font-display text-lg text-white">Details</h2>
          <input className={INPUT} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} placeholder="Auction name" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-ocean-400">
              Bidding opens
              <input type="datetime-local" className={INPUT} value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} />
            </label>
            <label className="text-xs text-ocean-400">
              First lot ends
              <input type="datetime-local" className={INPUT} value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} />
            </label>
            <label className="text-xs text-ocean-400">
              Pickup area (no street address)
              <input className={INPUT} value={f.pickupArea} onChange={(e) => setF({ ...f, pickupArea: e.target.value })} maxLength={120} placeholder="At the March meeting, Gold River" />
            </label>
            <label className="text-xs text-ocean-400">
              Bids go up by ($)
              <input className={INPUT} inputMode="decimal" value={f.increment} onChange={(e) => setF({ ...f, increment: e.target.value })} />
            </label>
          </div>
          <textarea className={`${INPUT} min-h-[80px] py-2`} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={5000} placeholder="About this auction" />
          <textarea className={`${INPUT} min-h-[80px] py-2`} value={f.rules} onChange={(e) => setF({ ...f, rules: e.target.value })} maxLength={5000} placeholder="Rules: payment, pickup, bagging, no-shows" />
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!!busy}
              onClick={() =>
                run("save", {
                  action: "update",
                  auctionId: auction.id,
                  title: f.title,
                  description: f.description,
                  rules: f.rules,
                  pickupArea: f.pickupArea,
                  startsAt: new Date(f.startsAt).toISOString(),
                  endsAt: new Date(f.endsAt).toISOString(),
                  incrementCents: Math.round((Number(f.increment) || 1) * 100),
                })
              }
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-ocean-700 px-4 text-white hover:bg-ocean-600 disabled:opacity-50"
            >
              {busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />} Save details
            </button>
            {saved && <span className="text-sm text-emerald-300">Saved</span>}
          </div>
        </section>
      )}

      <section className={CARD}>
        <h2 className="mb-3 font-display text-lg text-white">Lots ({live.length})</h2>
        {live.length === 0 ? (
          <p className="text-sm text-ocean-400">No lots yet.</p>
        ) : (
          <ul className="divide-y divide-ocean-800/60">
            {live.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="w-10 text-ocean-500">#{l.number}</span>
                <span className="min-w-0 flex-1 truncate text-white">{l.title}</span>
                <span className="text-ocean-400">{l.seller}</span>
                <span className="w-20 text-right text-ocean-200">{money(l.price)}</span>
                <span className="w-20 text-right text-xs text-ocean-400">
                  {l.status === "open" ? `${l.bids} bids` : l.status === "sold" ? "Sold" : "No bids"}
                </span>
                {l.status === "open" && l.bids === 0 && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => {
                      if (window.confirm(`Take down lot ${l.number}?`)) run(`w-${l.id}`, { action: "withdraw_lot", lotId: l.id });
                    }}
                    className="text-xs text-coral-400 hover:underline"
                  >
                    Take down
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {results.length > 0 && (
        <section className={CARD}>
          <h2 className="font-display text-lg text-white">Winners and payment</h2>
          <p className="mb-3 text-sm text-ocean-400">
            Winners pay by card on the auction page within 48 hours, straight to your club&apos;s Stripe. Lots mark
            themselves paid. Unpaid wins cancel themselves after 48 hours, or void one sooner if the winner backs out.
            Refunds are done from your club&apos;s Stripe.
          </p>
          <p className="mb-3 text-sm text-ocean-300">
            Paid: {money(results.filter((l) => l.paid === "paid_card").reduce((n, l) => n + l.price, 0))} ·
            Waiting: {money(results.filter((l) => l.paid === "unpaid").reduce((n, l) => n + l.price, 0))}
          </p>
          <ul className="divide-y divide-ocean-800/60">
            {results.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-sm">
                <span className="w-10 text-ocean-500">#{l.number}</span>
                <span className="min-w-0 flex-1 truncate text-white">{l.title}</span>
                <span className="text-ocean-200">{l.winner ?? "Member"}</span>
                <span className="w-20 text-right font-medium text-white">{money(l.price)}</span>
                {l.paid === "paid_card" || l.paid === "paid_at_club" ? (
                  <span className="rounded-lg bg-emerald-500/10 px-2 py-1 text-xs text-emerald-300">Paid</span>
                ) : l.paid === "void" ? (
                  <span className="flex items-center gap-2">
                    <span className="rounded-lg bg-coral-500/10 px-2 py-1 text-xs text-coral-300">Cancelled</span>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => run(`p-${l.id}`, { action: "mark_paid", lotId: l.id, paid: "unpaid" })}
                      className="text-xs text-ocean-300 hover:underline"
                    >
                      Give 48 more hours
                    </button>
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="rounded-lg bg-amber-500/10 px-2 py-1 text-xs text-amber-200">
                      Waiting{l.payBy ? ` (due ${new Date(l.payBy).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric" })})` : ""}
                    </span>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => {
                        if (window.confirm(`Cancel ${l.winner ?? "this member"}'s win on lot ${l.number}?`)) run(`p-${l.id}`, { action: "mark_paid", lotId: l.id, paid: "void" });
                      }}
                      className="text-xs text-coral-400 hover:underline"
                    >
                      Cancel win
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {sellerTotals.length > 0 && (
        <section className={CARD}>
          <h2 className="font-display text-lg text-white">Sales by seller</h2>
          <p className="mb-3 text-sm text-ocean-400">
            Sold lots, not counting cancelled wins, before the 8% fee and your club&apos;s split. Settle up with sellers the
            way your club always does.
          </p>
          <ul className="space-y-1 text-sm">
            {sellerTotals.map((t) => (
              <li key={t.seller} className="flex justify-between rounded-lg bg-ocean-950/40 px-3 py-1.5">
                <span className="text-ocean-100">{t.seller}</span>
                <span className="text-ocean-300">
                  {t.sold} sold · <span className="text-white">{money(t.total)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
