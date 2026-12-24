"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, PackageOpen, Star } from "lucide-react";
import ReviewDialog from "@/components/marketplace/ReviewDialog";
import type { DealStatus, ReviewState } from "@/lib/deals/shared";

/** The deal strip at the top of a conversation: the buyer answers here, and both people see where it stands. */
export default function DealCard({
  dealId,
  status,
  isWanted,
  isOwner,
  otherName,
  review,
}: {
  dealId: string;
  status: DealStatus;
  isWanted: boolean;
  /** The person who posted the ad. */
  isOwner: boolean;
  otherName: string;
  review: ReviewState | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function answer(action: string) {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch("/api/listings/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dealId, action }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error);
      }
      router.refresh();
    } catch (e) {
      setError((e instanceof Error && e.message) || "That didn't save. Try again.");
    }
    setBusy(null);
  }

  // Undone or refused picks aren't a deal. The seller hears about a refusal in the bell and on My Listings.
  if (status === "cancelled" || status === "not_me") return null;

  const btn = (action: string, label: string, primary = false) => (
    <button
      type="button"
      onClick={() => answer(action)}
      disabled={busy !== null}
      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm transition-colors disabled:opacity-60 ${
        primary
          ? "bg-emerald-500/90 font-medium text-ocean-950 hover:bg-emerald-400"
          : "border border-ocean-700/60 text-ocean-200 hover:border-ocean-600 hover:text-white"
      }`}
    >
      {busy === action && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {label}
    </button>
  );

  let text: string;
  let buttons: React.ReactNode = null;
  if (status === "confirmed") {
    text = isWanted ? "Deal done. You both confirmed it." : isOwner ? `Deal done. ${otherName} got it.` : "Deal done. You got it.";
  } else if (isOwner) {
    text =
      status === "not_received"
        ? `${otherName} hasn't received it yet. Send an update, or the tracking number if you shipped it.`
        : `Waiting for ${otherName} to confirm${isWanted ? "" : " they got it"}.`;
    if (status === "pending") buttons = btn("cancel", "Wrong person");
  } else if (status === "not_received") {
    text = "You said it hasn't arrived. Tap below once it does.";
    buttons = btn("confirm", "I got it now", true);
  } else {
    text = isWanted ? `${otherName} says they got it from you. Is that right?` : `${otherName} marked you as the buyer. Did you get it?`;
    buttons = (
      <>
        {btn("confirm", isWanted ? "Yes, that was me" : "Yes, I got it", true)}
        {!isWanted && btn("not_received", "I haven't received it")}
        {btn("not_me", "This wasn't me")}
      </>
    );
  }

  // Where the reviews stand, under the deal itself.
  let note: string | null = null;
  if (review?.kind === "open" && review.theyReviewed) note = `${otherName} left you a review. Leave yours to see it.`;
  else if (review?.kind === "later" && !isOwner) note = `If it still hasn't arrived by ${review.on}, you can leave a review.`;
  else if (review?.kind === "done") {
    const stars = `${review.rating} ${review.rating === 1 ? "star" : "stars"}`;
    note = review.showing ? `You gave ${stars}. Your review is showing.` : `You gave ${stars}. It shows when ${otherName} leaves theirs, or on ${review.on}.`;
  }

  const done = status === "confirmed";
  return (
    <div
      className={`mb-3 shrink-0 rounded-2xl border px-4 py-3 ${
        done
          ? "border-emerald-500/30 bg-emerald-500/10"
          : status === "not_received"
            ? "border-amber-500/30 bg-amber-500/10"
            : "border-ocean-700/60 bg-ocean-900/60"
      }`}
    >
      <p className="flex items-start gap-2 text-sm text-ocean-50">
        {done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <PackageOpen className="mt-0.5 h-4 w-4 shrink-0 text-ocean-300" />}
        <span className="min-w-0 break-words">{text}</span>
      </p>
      {note && <p className="mt-1 pl-6 text-xs text-ocean-300">{note}</p>}
      {(buttons || review?.kind === "open") && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {buttons}
          {review?.kind === "open" && (
            <button
              type="button"
              onClick={() => setReviewing(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm transition-colors ${
                buttons
                  ? "border border-ocean-700/60 text-ocean-200 hover:border-ocean-600 hover:text-white"
                  : "bg-emerald-500/90 font-medium text-ocean-950 hover:bg-emerald-400"
              }`}
            >
              <Star className="h-3.5 w-3.5" />
              Leave a review
            </button>
          )}
        </div>
      )}
      {reviewing && (
        <ReviewDialog
          dealId={dealId}
          otherName={otherName}
          onClose={() => setReviewing(false)}
          onDone={() => {
            setReviewing(false);
            router.refresh();
          }}
        />
      )}
      {error && <p className="mt-2 text-sm text-coral-300">{error}</p>}
    </div>
  );
}
