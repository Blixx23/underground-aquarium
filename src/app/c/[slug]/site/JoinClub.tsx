"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Clock, Loader2, UserPlus } from "lucide-react";

/** Join the club (or ask to), from the club page header. */
export default function JoinClub({
  clubId,
  clubName,
  state,
  signedIn,
  loginHref,
  needsOk,
}: {
  clubId: string;
  clubName: string;
  state: "none" | "pending" | "lapsed";
  signedIn: boolean;
  loginHref: string;
  needsOk: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"active" | "pending" | null>(null);

  async function act(action: "join" | "cancel") {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/clubs/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clubId, action }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(j.error || "Something went wrong.");
    if (action === "join") setDone(j.status === "pending" ? "pending" : "active");
    router.refresh();
  }

  const btn =
    "inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50 sm:w-auto";

  if (!signedIn) {
    return (
      <Link href={loginHref} className={btn}>
        <UserPlus className="h-4 w-4" /> Join {clubName}
      </Link>
    );
  }
  if (done === "active") {
    return (
      <p className="inline-flex items-center gap-1.5 text-sm text-emerald-300">
        <Check className="h-4 w-4" /> You&apos;re in. Welcome!
      </p>
    );
  }
  if (state === "pending" || done === "pending") {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="inline-flex items-center gap-1.5 text-amber-200">
          <Clock className="h-4 w-4" /> Request sent. An officer will OK it soon.
        </span>
        <button type="button" onClick={() => act("cancel")} disabled={busy} className="text-xs text-ocean-400 hover:text-coral-400">
          Cancel request
        </button>
      </div>
    );
  }
  return (
    <div>
      <button type="button" onClick={() => act("join")} disabled={busy} className={btn}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
        {state === "lapsed" ? "Rejoin" : needsOk ? "Ask to join" : `Join ${clubName}`}
      </button>
      {error && <p className="mt-2 text-sm text-coral-400">{error}</p>}
    </div>
  );
}
