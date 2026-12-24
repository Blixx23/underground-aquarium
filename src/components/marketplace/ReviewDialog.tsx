"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Star, X } from "lucide-react";
import { MAX_REVIEW_LENGTH } from "@/lib/deals/shared";

/** Stars and a few words about the other person in a deal. */
export default function ReviewDialog({
  dealId,
  otherName,
  onClose,
  onDone,
}: {
  dealId: string;
  otherName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/listings/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dealId, rating, body }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error);
      onDone();
    } catch (e) {
      setError((e instanceof Error && e.message) || "That didn't save. Try again.");
      setBusy(false);
    }
  }

  // No closing on an outside tap here: it would throw away what they typed.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="review-dialog-title" className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-ocean-800/60 bg-ocean-900 p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id="review-dialog-title" className="min-w-0 break-words text-lg font-semibold text-white">
            How was your deal with {otherName}?
          </h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="-m-1 p-1 text-ocean-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div role="radiogroup" aria-label="Star rating" className="my-4 flex justify-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} ${n === 1 ? "star" : "stars"}`} onClick={() => setRating(n)} className="p-1.5">
              <Star className={`h-8 w-8 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-ocean-600 hover:text-ocean-400"}`} />
            </button>
          ))}
        </div>
        <textarea
          aria-label="Your review"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={MAX_REVIEW_LENGTH}
          rows={3}
          placeholder="Good packing? Easy to deal with? (optional)"
          className="w-full rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 py-2.5 text-base text-white placeholder:text-ocean-500 focus:border-ocean-500 focus:outline-none sm:text-sm"
        />
        <p className="mt-2 text-xs text-ocean-400">
          {`Your review stays hidden until ${otherName} leaves theirs, or 14 days pass. It goes on their profile with your name, and you can't change it later.`}
        </p>
        {error && <p className="mt-3 text-sm text-coral-300">{error}</p>}
        <button
          type="button"
          onClick={save}
          disabled={busy || rating < 1}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/90 px-5 py-3 font-medium text-ocean-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Leave review
        </button>
      </div>
    </div>,
    document.body
  );
}
