"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Leave the club, from the bottom of the About tab. */
export default function LeaveClub({ clubId, clubName }: { clubId: string; clubName: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  async function leave() {
    if (!window.confirm(`Leave ${clubName}? You can join again later.`)) return;
    const res = await fetch("/api/clubs/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clubId, action: "leave" }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return setError(j.error || "Couldn't leave the club.");
    router.push("/");
    router.refresh();
  }
  return (
    <div className="text-center">
      <button type="button" onClick={leave} className="text-xs text-ocean-500 hover:text-coral-400">
        Leave {clubName}
      </button>
      {error && <p className="mt-1 text-sm text-coral-400">{error}</p>}
    </div>
  );
}
