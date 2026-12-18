"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, BellRing, Loader2 } from "lucide-react";

/** "Notify me when they join": the visitor's way to say they want this club here. */
export default function NotifyClub({
  knownClubId,
  signedIn,
  here,
  initialOn,
  initialCount,
}: {
  knownClubId: string;
  signedIn: boolean;
  here: string;
  initialOn: boolean;
  initialCount: number;
}) {
  const [on, setOn] = useState(initialOn);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs/watch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ knownClubId, on: !on }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't save that. Try again.");
      setOn(j.on);
      setCount(j.count);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const others = on ? count - 1 : count;
  const note =
    count === 0
      ? "Be the first to ask for this club."
      : on
        ? others > 0
          ? `You and ${others} ${others === 1 ? "other person" : "others"} want this club here.`
          : "You'll hear the moment they join."
        : `${count} ${count === 1 ? "person wants" : "people want"} this club here.`;

  return (
    <div>
      {signedIn ? (
        <button
          type="button"
          onClick={toggle}
          disabled={busy}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:opacity-60 ${
            on
              ? "border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
              : "bg-emerald-600 text-white hover:bg-emerald-500"
          }`}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : on ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
          {on ? "We'll tell you when they join" : "Notify me when they join"}
        </button>
      ) : (
        <Link
          href={`/login?next=${encodeURIComponent(here)}`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
        >
          <Bell className="h-4 w-4" /> Notify me when they join
        </Link>
      )}
      <p className="mt-2 text-xs text-ocean-400">{note}</p>
      {error && <p className="mt-1 text-sm text-coral-400">{error}</p>}
    </div>
  );
}
