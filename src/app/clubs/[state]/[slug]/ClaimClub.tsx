"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";

/**
 * Claiming a club page. Anyone who runs the club can claim it; the page starts as a
 * "New club" and earns Verified through meeting check-ins or Stripe payouts.
 */
export default function ClaimClub({
  knownClubId,
  clubName,
  signedIn,
  here,
}: {
  knownClubId: string;
  clubName: string;
  signedIn: boolean;
  here: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(here)}`}
        className="flex min-h-[48px] items-center justify-center rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500"
      >
        Sign in to claim this club
      </Link>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500"
      >
        Claim this club
      </button>
    );
  }

  async function claim() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ knownClubId, role }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't claim the club. Try again.");
      router.push(`/c/${j.slug}/admin`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't claim the club. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm text-ocean-300">
        Your role in the club
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          maxLength={60}
          placeholder="President, secretary, auction chair..."
          className="mt-1 w-full rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 py-2.5 text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none"
        />
      </label>
      <label className="flex items-start gap-2 text-sm text-ocean-200">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1 accent-emerald-500" />
        I&apos;m 18 or older, I help run {clubName}, and I&apos;m setting up its page for the club.
      </label>
      <p className="text-xs text-ocean-400">
        Your page starts as a New club. It gets the Verified badge when 10 members check in at a meeting, or when the
        club connects its own payout account.
      </p>
      <button
        type="button"
        onClick={claim}
        disabled={busy || !confirm || !role.trim()}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} Claim and set up the page
      </button>
      {error && <p className="text-sm text-coral-400">{error}</p>}
    </div>
  );
}
