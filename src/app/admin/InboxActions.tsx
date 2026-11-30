"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/**
 * Approve / decline buttons on an Inbox item. They call the same endpoints the
 * queue's own screen uses, so the member gets the same notice either way.
 */
export default function InboxActions({
  queue,
  id,
  extra,
}: {
  queue: string;
  id: string;
  extra?: Record<string, string | null>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(approve: boolean) {
    setBusy(approve ? "yes" : "no");
    setError(null);
    try {
      if (queue === "Events to approve") {
        const res = await fetch("/api/admin/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, action: approve ? "approve" : "decline", note: null }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(json.error || "Couldn't save that.");
      } else if (queue === "Glossary terms") {
        const { error: err } = await createClient().rpc("review_glossary_suggestion", {
          p_id: id,
          p_approve: approve,
          p_term: extra?.term ?? "",
          p_definition: extra?.definition ?? "",
          p_category: extra?.category || null,
        });
        if (err) throw new Error(err.message);
      }
      setDone(approve ? "Approved" : "Declined");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that.");
      setBusy(null);
    }
  }

  if (done) return <span className="shrink-0 text-xs font-medium text-emerald-300">{done}</span>;

  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {error && <span className="max-w-[10rem] truncate text-xs text-coral-400" title={error}>{error}</span>}
      <button
        type="button"
        onClick={() => decide(true)}
        disabled={!!busy}
        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-ocean-950 hover:bg-emerald-400 disabled:opacity-50"
      >
        {busy === "yes" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Approve
      </button>
      <button
        type="button"
        onClick={() => {
          if (window.confirm(queue === "Events to approve" ? "Decline and remove this event?" : "Reject this term?")) decide(false);
        }}
        disabled={!!busy}
        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-ocean-200 hover:bg-white/10 disabled:opacity-50"
      >
        {busy === "no" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />} Decline
      </button>
    </span>
  );
}
