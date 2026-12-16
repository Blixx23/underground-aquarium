"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, CreditCard, Gavel, Loader2, Plus } from "lucide-react";
import { CLUB_AUCTION_TERMS_PATH } from "@/lib/auctions/shared";

/** Club HQ: start an auction, and jump to the club's auctions. */

export type HqAuction = { id: string; slug: string; title: string; status: string; startsAt: string };

const INPUT =
  "w-full min-h-[44px] rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";

export default function AuctionsPanel({
  clubId,
  clubSlug,
  auctions,
  hasStripe,
  cardsReady,
  canConnect,
  termsAcceptedAt,
  stripeReviewing,
}: {
  clubId: string;
  clubSlug: string;
  auctions: HqAuction[];
  hasStripe: boolean;
  cardsReady: boolean;
  canConnect: boolean;
  termsAcceptedAt: string | null;
  stripeReviewing: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [agree, setAgree] = useState(false);
  const needsTerms = !termsAcceptedAt;

  async function connect() {
    setConnecting(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs/stripe-connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId, agree }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.url) throw new Error(j.error || "Couldn't reach Stripe.");
      window.location.href = j.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't reach Stripe.");
      setConnecting(false);
    }
  }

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
        lots end one after another, and a late bid adds 2 minutes so nobody gets sniped. Winners pay by card, straight to
        your club&apos;s own Stripe account.
      </p>

      {cardsReady ? (
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-300">
            <CheckCircle2 className="h-4 w-4" /> Your club&apos;s Stripe is connected and can take cards.
          </p>
          {termsAcceptedAt ? (
            <p className="text-xs text-ocean-400">
              Your club agreed to the{" "}
              <a href={CLUB_AUCTION_TERMS_PATH} target="_blank" rel="noreferrer" className="underline">
                Club Auction Terms
              </a>{" "}
              on {new Date(termsAcceptedAt).toLocaleDateString()}.
            </p>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-ocean-200">
              The Club Auction Terms were updated. Agree to the new version to start new auctions.
              {canConnect && (
                <label className="mt-2 flex items-start gap-2">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 accent-emerald-500" />
                  <span>
                    For my club, I agree to the{" "}
                    <a href={CLUB_AUCTION_TERMS_PATH} target="_blank" rel="noreferrer" className="text-white underline">
                      Club Auction Terms
                    </a>
                    .
                  </span>
                </label>
              )}
              {canConnect && (
                <button
                  type="button"
                  onClick={connect}
                  disabled={connecting || !agree}
                  className="mt-2 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-600 px-3 text-sm text-white hover:bg-emerald-500 disabled:opacity-40"
                >
                  {connecting && <Loader2 className="h-4 w-4 animate-spin" />} Agree and continue
                </button>
              )}
            </div>
          )}
        </div>
      ) : stripeReviewing ? (
        <div className="rounded-xl border border-ocean-700/60 bg-ocean-950/40 p-4">
          <p className="font-medium text-white">Stripe is checking your club&apos;s details</p>
          <p className="mt-1 text-sm text-ocean-300">
            You&apos;ve finished Stripe&apos;s form. Stripe usually switches on card payments within a few minutes, sometimes
            a day or two. Come back here and you&apos;ll be able to start an auction. If Stripe needs anything else, it
            emails you.
          </p>
          {canConnect && (
            <button type="button" onClick={connect} disabled={connecting} className="mt-3 text-sm text-emerald-300 hover:underline disabled:opacity-50">
              Open my Stripe setup
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
          <p className="font-medium text-white">{hasStripe ? "Finish setting up Stripe" : "Step 1: connect your club's Stripe"}</p>
          <p className="mt-1 text-sm text-ocean-300">
            Auction money goes straight to your club. One simple fee: 8% of each sale, card processing included.
            Setting it up takes about 10 minutes and needs your club&apos;s bank details. It also gives your club the
            Verified badge.
          </p>
          {canConnect && needsTerms && (
            <label className="mt-3 flex items-start gap-2 text-sm text-ocean-200">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 accent-emerald-500" />
              <span>
                For my club, I agree to the{" "}
                <a href={CLUB_AUCTION_TERMS_PATH} target="_blank" rel="noreferrer" className="text-white underline">
                  Club Auction Terms
                </a>
                , including the 8% fee on each sale, and I confirm I can agree for the club.
              </span>
            </label>
          )}
          {canConnect ? (
            <button
              type="button"
              onClick={connect}
              disabled={connecting || (needsTerms && !agree)}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {connecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {hasStripe ? "Continue Stripe setup" : "Connect Stripe"}
            </button>
          ) : (
            <p className="mt-2 text-sm text-ocean-400">Your club&apos;s owner or an admin can connect it.</p>
          )}
        </div>
      )}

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

      {error && !open && <p className="text-sm text-coral-400">{error}</p>}

      {!cardsReady || needsTerms ? null : !open ? (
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
