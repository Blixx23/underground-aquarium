"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Loader2, Trash2, Undo2 } from "lucide-react";
import { Stars } from "@/components/reviews/Stars";
import { DEAL_REVIEW_REASONS, dealReasonLabel, fillDealMessage } from "@/lib/deals/reviewReasons";

export type AdminMemberReview = {
  id: string;
  reviewer: string | null;
  subject: string;
  rating: number;
  body: string | null;
  createdAt: string;
  removedReason: string | null;
  hidden: boolean;
  reports: { reason: string; details: string | null; reporter: string }[];
};

function Card({ r }: { r: AdminMemberReview }) {
  const router = useRouter();
  const first = r.reports[0]?.reason ?? "other";
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(first);
  const [message, setMessage] = useState(() => fillDealMessage(first, r.reviewer ?? "there", r.subject));
  const [send, setSend] = useState(Boolean(r.reviewer));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(action: "keep" | "remove" | "restore") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/member-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reviewId: r.id, reason, message: send ? message : "" }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error);
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError((e instanceof Error && e.message) || "Something went wrong.");
    }
    setBusy(false);
  }

  const small = "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50";
  return (
    <div className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium text-white">{r.reviewer ?? "Former member"}</span>
        <Stars n={r.rating} />
        <span className="text-ocean-500">for</span>
        <Link href={`/u/${r.subject}?tab=reviews`} target="_blank" className="text-emerald-300 hover:text-emerald-200">
          {r.subject}
        </Link>
        <span className="ml-auto text-xs text-ocean-500">
          {new Date(r.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "America/Los_Angeles" })}
        </span>
      </div>
      <p className={`mt-2 whitespace-pre-wrap break-words text-sm ${r.body ? "text-ocean-200" : "italic text-ocean-500"}`}>{r.body ?? "Stars only, no words."}</p>
      {r.hidden && <p className="mt-1 text-xs text-ocean-500">Not showing yet: waiting for the other review.</p>}
      {r.reports.length > 0 && (
        <ul className="mt-3 space-y-1 border-l-2 border-amber-500/30 pl-3 text-xs text-ocean-300">
          {r.reports.map((x, i) => (
            <li key={i}>
              <span className="text-amber-200">{dealReasonLabel(x.reason)}</span> · {x.reporter}
              {x.details && <span className="block text-ocean-400">&ldquo;{x.details}&rdquo;</span>}
            </li>
          ))}
        </ul>
      )}
      {r.removedReason ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-xs text-coral-300">Removed: {dealReasonLabel(r.removedReason)}</span>
          <button type="button" onClick={() => act("restore")} disabled={busy} className={`${small} border-white/10 text-ocean-300 hover:text-white`}>
            <Undo2 className="h-3.5 w-3.5" /> Put it back
          </button>
        </div>
      ) : open ? (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <select
            aria-label="Why it's coming down"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setMessage(fillDealMessage(e.target.value, r.reviewer ?? "there", r.subject));
            }}
            className="w-full rounded-lg border border-white/10 bg-ocean-950 px-3 py-2 text-base text-white sm:text-sm"
          >
            {DEAL_REVIEW_REASONS.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
          <label className="my-2 flex items-center gap-2 text-sm text-ocean-200">
            <input type="checkbox" checked={send} disabled={!r.reviewer} onChange={(e) => setSend(e.target.checked)} className="h-4 w-4 accent-emerald-500" />
            Message the reviewer from the Underground Aquarium account
          </label>
          {send && (
            <textarea aria-label="Message" value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={4000} className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white sm:text-sm" />
          )}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => act("remove")} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-coral-500 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-coral-400 disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Remove review
            </button>
            <button type="button" onClick={() => setOpen(false)} className="px-2 text-sm text-ocean-300 hover:text-white">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => setOpen(true)} className={`${small} border-coral-400/40 bg-coral-500/10 text-coral-300 hover:bg-coral-500/20`}>
            <Trash2 className="h-3.5 w-3.5" /> Remove…
          </button>
          {r.reports.length > 0 && (
            <button type="button" onClick={() => act("keep")} disabled={busy} className={`${small} border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20`}>
              <Check className="h-3.5 w-3.5" /> Keep it up
            </button>
          )}
        </div>
      )}
      {error && <p className="mt-2 text-xs text-coral-300">{error}</p>}
    </div>
  );
}

/** Members' reviews of each other, from classified deals. Reported ones first. */
export default function MemberReviewsAdmin({ items, waitingOnly = false }: { items: AdminMemberReview[]; waitingOnly?: boolean }) {
  const cards = items.map((r) => <Card key={`${r.id}-${r.removedReason ?? ""}`} r={r} />);
  if (waitingOnly) return <div className="space-y-3">{cards}</div>;
  const waiting = items.filter((r) => r.reports.length > 0).length;
  return (
    <section className="mt-12 border-t border-ocean-800/60 pt-8">
      <h2 className="mb-1 font-display text-xl text-white">Member reviews{waiting ? ` (${waiting} reported)` : ""}</h2>
      <p className="mb-3 text-sm text-ocean-400">What buyers and sellers left each other after a classified deal. Reported ones come first.</p>
      {items.length ? (
        <div className="space-y-3">
          {cards}
        </div>
      ) : (
        <p className="text-sm text-ocean-400">None yet.</p>
      )}
    </section>
  );
}
