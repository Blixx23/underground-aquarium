"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { DEAL_REVIEW_REASONS } from "@/lib/deals/reviewReasons";

/** The flag on a member's review. */
export default function ReportMemberReview({ reviewId }: { reviewId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/listings/reviews/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, reason, details }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error);
      setSent(true);
    } catch (e) {
      setError((e instanceof Error && e.message) || "Couldn't send the report. Try again.");
    }
    setBusy(false);
  }

  if (sent) return <p className="mt-2 text-xs text-ocean-400">Thanks, we&apos;ll take a look at this review.</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 inline-flex items-center gap-1 text-xs text-ocean-500 hover:text-amber-300">
        <Flag className="h-3 w-3" /> Report
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-xl border border-ocean-800/60 bg-ocean-950/40 p-3">
      <select
        aria-label="What's wrong with this review?"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        className="w-full rounded-lg border border-ocean-700/60 bg-ocean-950 px-3 py-2 text-base text-white sm:text-sm"
      >
        <option value="">What&apos;s wrong with this review?</option>
        {DEAL_REVIEW_REASONS.map((r) => (
          <option key={r.key} value={r.key}>
            {r.label}
          </option>
        ))}
      </select>
      <textarea
        aria-label="Details"
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        maxLength={1000}
        rows={2}
        placeholder="Anything that helps us check (optional)"
        className="mt-2 w-full rounded-lg border border-ocean-700/60 bg-ocean-950 px-3 py-2 text-base text-white placeholder:text-ocean-500 sm:text-sm"
      />
      {error && <p className="mt-1 text-xs text-coral-300">{error}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={send} disabled={busy || !reason} className="rounded-lg bg-ocean-600 px-3 py-1.5 text-sm text-white hover:bg-ocean-500 disabled:opacity-50">
          Send report
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-2 text-sm text-ocean-400 hover:text-white">
          Cancel
        </button>
      </div>
    </div>
  );
}
