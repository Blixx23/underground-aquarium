"use client";

import { useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";

/** A member picks a membership and pays for it on the club's own Stripe. */

export type PayType = { id: string; name: string; description: string | null; price_cents: number; period: "year" | "lifetime" };

const money = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;

export default function PayMembership({
  clubId,
  types,
  currentTypeId,
}: {
  clubId: string;
  types: PayType[];
  currentTypeId: string | null;
}) {
  const payable = types.filter((t) => t.price_cents > 0);
  const [pick, setPick] = useState<string>(
    payable.find((t) => t.id === currentTypeId)?.id ?? payable[0]?.id ?? ""
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = payable.find((t) => t.id === pick);

  async function pay() {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs/dues/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId, typeId: chosen.id }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.url) throw new Error(j.error || "Couldn't start checkout.");
      window.location.href = j.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start checkout.");
      setBusy(false);
    }
  }

  if (payable.length === 0) return null;
  return (
    <div className="space-y-2">
      <div className="space-y-2" role="radiogroup" aria-label="Membership">
        {payable.map((t) => (
          <label
            key={t.id}
            className={`flex min-h-[52px] cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 ${
              pick === t.id ? "border-emerald-500/60 bg-emerald-500/5" : "border-ocean-800/60"
            }`}
          >
            <input type="radio" name="membership" className="mt-1 accent-emerald-500" checked={pick === t.id} onChange={() => setPick(t.id)} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-white">{t.name}</span>
                <span className="shrink-0 text-sm text-ocean-200">
                  {money(t.price_cents)} {t.period === "lifetime" ? "once" : "a year"}
                </span>
              </span>
              {t.description && <span className="block text-xs text-ocean-400">{t.description}</span>}
            </span>
          </label>
        ))}
      </div>
      <button
        type="button"
        onClick={pay}
        disabled={busy || !chosen}
        className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500 disabled:opacity-50 sm:w-auto sm:px-6"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
        {chosen ? `Pay ${money(chosen.price_cents)}` : "Pay"}
      </button>
      {error && <p className="text-sm text-coral-400">{error}</p>}
    </div>
  );
}
