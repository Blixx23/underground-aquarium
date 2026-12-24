"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Loader2, X } from "lucide-react";
import Avatar from "@/components/profile/Avatar";
import type { DealCandidate } from "@/lib/deals/shared";

/**
 * "Who bought it?": marks an ad sold and, if the owner picks someone who
 * messaged them about it, asks that member to confirm. With `alreadySold` it
 * only adds the buyer.
 */
export default function SoldDialog({
  listingId,
  title,
  isWanted,
  alreadySold = false,
  onClose,
  onDone,
}: {
  listingId: string;
  title?: string;
  isWanted: boolean;
  alreadySold?: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [people, setPeople] = useState<DealCandidate[] | null>(null);
  // null = nothing chosen yet, "" = someone else / skip.
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    fetch(`/api/listings/sold?listingId=${encodeURIComponent(listingId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: { candidates: DealCandidate[] }) => on && setPeople(d.candidates))
      // Not being able to list people should never stop someone marking an ad sold.
      .catch(() => on && setPeople([]));
    return () => {
      on = false;
    };
  }, [listingId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/listings/sold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, partnerId: pick || null }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(d.error);
      }
      onDone();
    } catch (e) {
      setError((e instanceof Error && e.message) || "Couldn't update it. Try again.");
      setBusy(false);
    }
  }

  const nobody = people !== null && people.length === 0;
  const chosen = people?.find((p) => p.id === pick);
  const heading = nobody && !alreadySold ? (isWanted ? "Mark as found?" : "Mark as sold?") : isWanted ? "Who did you get it from?" : "Who bought it?";
  const row = (on: boolean) =>
    `flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
      on ? "border-emerald-500/60 bg-emerald-500/10" : "border-ocean-800/60 bg-ocean-950/40 hover:border-ocean-600"
    }`;

  // Portaled to the page body: the message header it opens from clips its contents.
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:items-center"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sold-dialog-title"
        className="flex max-h-[80dvh] w-full max-w-md flex-col rounded-2xl border border-ocean-800/60 bg-ocean-900 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1 flex items-start justify-between gap-3">
          <h2 id="sold-dialog-title" className="text-lg font-semibold text-white">
            {heading}
          </h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="-m-1 p-1 text-ocean-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        {title && <p className="truncate text-sm text-ocean-300">{title}</p>}

        {people === null ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-ocean-400" />
          </div>
        ) : nobody ? (
          <p className="my-4 text-sm text-ocean-300">
            {alreadySold
              ? "There's nobody left to pick. Only members who messaged you about this ad show up here."
              : "It comes off the marketplace, and you can repost it from My Listings."}
          </p>
        ) : (
          <>
            <p className="mb-3 mt-1 text-sm text-ocean-400">
              {isWanted ? "We'll ask them to confirm it." : "We'll ask them to confirm they got it."}
            </p>
            <div role="radiogroup" aria-labelledby="sold-dialog-title" className="-mx-1 min-h-0 space-y-2 overflow-y-auto px-1">
              {people.map((p) => (
                <button key={p.id} type="button" role="radio" aria-checked={pick === p.id} onClick={() => setPick(p.id)} className={row(pick === p.id)}>
                  <Avatar name={p.name} src={p.avatar} size={36} />
                  <span className="min-w-0 flex-1 truncate text-white">{p.name}</span>
                  {pick === p.id && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />}
                </button>
              ))}
              {!alreadySold && (
                <button type="button" role="radio" aria-checked={pick === ""} onClick={() => setPick("")} className={row(pick === "")}>
                  <span className="min-w-0 flex-1 py-1.5 text-ocean-200">Someone else, or skip this</span>
                  {pick === "" && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />}
                </button>
              )}
            </div>
          </>
        )}

        {error && <p className="mt-3 text-sm text-coral-300">{error}</p>}

        {people !== null && !(nobody && alreadySold) && (
          <button
            type="button"
            onClick={save}
            disabled={busy || (!nobody && pick === null)}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/90 px-5 py-3 font-medium text-ocean-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span className="truncate">
              {alreadySold
                ? chosen
                  ? `Ask ${chosen.name}`
                  : "Pick someone"
                : chosen
                  ? `${isWanted ? "Found it from" : "Mark as sold to"} ${chosen.name}`
                  : isWanted
                    ? "Mark as found"
                    : "Mark as sold"}
            </span>
          </button>
        )}
      </div>
    </div>,
    document.body
  );
}
