"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Gavel, Loader2, Plus } from "lucide-react";

/** Club HQ: start an auction, and jump to the club's auctions. */

export type HqAuction = { id: string; slug: string; title: string; status: string; startsAt: string };

const INPUT =
  "w-full min-h-[44px] rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";

export default function AuctionsPanel({ clubId, clubSlug, auctions }: { clubId: string; clubSlug: string; auctions: HqAuction[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auctions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          clubId,
          title,
          startsAt: startsAt ? new Date(startsAt).toISOString() : "",
          endsAt: endsAt ? new Date(endsAt).toISOString() : "",
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't make the auction.");
      router.push(`/c/${clubSlug}/auctions/${j.slug}/manage`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't make the auction.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ocean-400">
        Run an online auction for your club. Members list their own lots and bid from their phones. Prices update live,
        lots end one after another, and a late bid adds 2 minutes so nobody gets sniped.
      </p>

      {auctions.length > 0 && (
        <ul className="space-y-1.5">
          {auctions.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-lg bg-ocean-950/40 px-3 py-2 text-sm">
              <Gavel className="h-4 w-4 shrink-0 text-ocean-400" />
              <Link href={`/c/${clubSlug}/auctions/${a.slug}`} className="min-w-0 flex-1 truncate text-white hover:underline">
                {a.title}
              </Link>
              <span className="text-xs text-ocean-400">{a.status === "draft" ? "Draft" : a.status === "ended" ? "Ended" : a.status === "cancelled" ? "Cancelled" : "Live"}</span>
              <Link href={`/c/${clubSlug}/auctions/${a.slug}/manage`} className="text-xs text-emerald-300 hover:underline">
                Manage
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
        >
          <Plus className="h-4 w-4" /> New auction
        </button>
      ) : (
        <form onSubmit={create} className="space-y-3 rounded-xl border border-ocean-800/60 p-3">
          <input className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Spring auction 2027" required />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-ocean-400">
              Bidding opens
              <input type="datetime-local" className={INPUT} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
            </label>
            <label className="text-xs text-ocean-400">
              First lot ends
              <input type="datetime-local" className={INPUT} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required />
            </label>
          </div>
          <p className="text-xs text-ocean-500">It starts as a draft only officers can see. You add the details and go live next.</p>
          <button
            type="submit"
            disabled={busy || !title.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Make the draft
          </button>
          {error && <p className="text-sm text-coral-400">{error}</p>}
        </form>
      )}
    </div>
  );
}
