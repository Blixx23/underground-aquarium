"use client";

import { useState } from "react";
import { CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import { money } from "@/lib/auctions/shared";

/** What this member won, and the one button to pay for all of it. */
export default function PayBanner({
  auctionId,
  owed,
  dueBy,
  paid,
  justPaid,
}: {
  auctionId: string;
  owed: { count: number; total: number };
  dueBy: string | null;
  paid: { count: number; total: number };
  justPaid: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auctions/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auctionId }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.url) throw new Error(j.error || "Couldn't start checkout.");
      window.location.href = j.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start checkout.");
      setBusy(false);
    }
  }

  if (owed.count === 0 && paid.count === 0) return null;

  return (
    <div className="space-y-3">
      {(justPaid || (owed.count === 0 && paid.count > 0)) && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-300" />
          <p className="text-emerald-100">
            Paid for {paid.count} {paid.count === 1 ? "lot" : "lots"} ({money(paid.total)}). Thanks! Pick up as the club
            explains above. A receipt is on its way to your email.
          </p>
        </div>
      )}
      {owed.count > 0 && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
          <p className="font-medium text-white">
            You won {owed.count} {owed.count === 1 ? "lot" : "lots"}: {money(owed.total)} to pay
          </p>
          <p className="mt-1 text-sm text-amber-100">
            Pay by card{dueBy ? ` by ${new Date(dueBy).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}, or the win is
            cancelled. Payment goes straight to the club.
          </p>
          <button
            type="button"
            onClick={pay}
            disabled={busy}
            className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500 disabled:opacity-50 sm:w-auto sm:px-6"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Pay {money(owed.total)} now
          </button>
          {error && <p className="mt-2 text-sm text-coral-400">{error}</p>}
        </div>
      )}
    </div>
  );
}
