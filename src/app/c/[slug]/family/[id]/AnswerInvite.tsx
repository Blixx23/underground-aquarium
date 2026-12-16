"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export default function AnswerInvite({ inviteId, slug }: { inviteId: string; slug: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  async function answer(action: "accept" | "decline") {
    setBusy(action);
    setError(null);
    const res = await fetch("/api/clubs/family", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, inviteId }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setError(j.error || "Something went wrong.");
    if (action === "accept") router.push(`/c/${j.slug || slug}`);
    else setDeclined(true);
  }

  if (declined) return <p className="mt-6 text-sm text-ocean-300">No problem. You weren&apos;t added.</p>;
  return (
    <div className="mt-6 space-y-2">
      <button
        type="button"
        onClick={() => answer("accept")}
        disabled={!!busy}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
      >
        {busy === "accept" && <Loader2 className="h-4 w-4 animate-spin" />} Yes, join
      </button>
      <button
        type="button"
        onClick={() => answer("decline")}
        disabled={!!busy}
        className="min-h-[44px] w-full rounded-xl text-sm text-ocean-300 hover:text-white disabled:opacity-50"
      >
        No thanks
      </button>
      {error && <p className="text-sm text-coral-400">{error}</p>}
    </div>
  );
}
