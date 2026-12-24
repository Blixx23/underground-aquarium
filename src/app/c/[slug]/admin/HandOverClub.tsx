"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { CLUB_BTN, CLUB_INPUT } from "@/lib/clubs/ui";

/** Owner only: pass the club to another member, for when officers change. */
export default function HandOverClub({ clubId, members }: { clubId: string; members: { id: string; name: string }[] }) {
  const router = useRouter();
  const [memberId, setMemberId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = members.find((m) => m.id === memberId);

  async function go() {
    if (!picked) return;
    if (!window.confirm(`Make ${picked.name} the owner? You'll stay on as an admin, and only they can hand it back.`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId, memberId }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error || "Couldn't change the owner.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change the owner.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 text-sm">
      <p className="text-ocean-300">
        Stepping down, or was someone new elected? Hand the club to them. They need to be an active member with an
        account, and 18 or older. If your club&apos;s Stripe is in your name, sort that out with Stripe too, since this
        doesn&apos;t change it.
      </p>
      {members.length === 0 ? (
        <p className="text-amber-200">Nobody else can take over yet. Add the new owner as a member first.</p>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} aria-label="New owner" className={CLUB_INPUT}>
            <option value="">Pick a member</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={go} disabled={!picked || busy} className={`${CLUB_BTN} shrink-0`}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Make them owner
          </button>
        </div>
      )}
      {error && <p className="text-coral-400">{error}</p>}
    </div>
  );
}
