"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, Loader2, MapPin } from "lucide-react";

/**
 * The member's side of meeting check-in. Location is optional and only used once, to tell
 * the club whether you're near the meeting. It is never saved.
 */
export default function CheckinClient({ sessionId, code }: { sessionId: string; code: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ clubName: string; clubSlug: string; justVerified: boolean } | null>(null);

  async function checkIn(shareLocation: boolean) {
    setBusy(true);
    setError(null);
    let spot: { lat: number; lng: number } | null = null;
    if (shareLocation && navigator.geolocation) {
      spot = await new Promise((resolve) =>
        navigator.geolocation.getCurrentPosition(
          (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
          () => resolve(null),
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
        )
      );
    }
    try {
      const res = await fetch("/api/clubs/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "checkin", sessionId, code, lat: spot?.lat ?? null, lng: spot?.lng ?? null }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't check you in. Try scanning again.");
      setDone(j);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't check you in. Try scanning again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen px-4 pb-28 pt-28">
      <div className="mx-auto max-w-md rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-6 text-center">
        {done ? (
          <>
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-300" />
            <h1 className="mt-3 font-display text-2xl text-white">You&apos;re checked in</h1>
            <p className="mt-1 text-ocean-300">Thanks for coming to {done.clubName}.</p>
            {done.justVerified && (
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-300">
                <BadgeCheck className="h-4 w-4" /> That made 10. Your club is now Verified!
              </p>
            )}
            <Link
              href={`/c/${done.clubSlug}`}
              className="mt-6 flex min-h-[48px] items-center justify-center rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500"
            >
              Go to the club page
            </Link>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl text-white">Check in to the meeting</h1>
            <p className="mt-2 text-sm text-ocean-300">
              Sharing your location helps the club know who&apos;s really in the room. We only check if you&apos;re
              nearby, and we don&apos;t save where you are.
            </p>
            <button
              type="button"
              onClick={() => checkIn(true)}
              disabled={busy || !sessionId || !code}
              className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <MapPin className="h-5 w-5" />} Check in
            </button>
            <button
              type="button"
              onClick={() => checkIn(false)}
              disabled={busy || !sessionId || !code}
              className="mt-3 min-h-[44px] w-full rounded-xl text-sm text-ocean-300 hover:text-white disabled:opacity-50"
            >
              Check in without location
            </button>
            {(!sessionId || !code) && (
              <p className="mt-4 text-sm text-coral-400">This link is missing its code. Scan the code on the screen again.</p>
            )}
            {error && <p className="mt-4 text-sm text-coral-400">{error}</p>}
          </>
        )}
      </div>
    </main>
  );
}
