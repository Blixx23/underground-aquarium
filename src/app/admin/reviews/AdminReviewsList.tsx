"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Star, Flag, Trash2, Check, Loader2, ExternalLink, Undo2, UserX, MessageSquare } from "lucide-react";
import { REVIEW_REASONS, fillMessage, reasonLabel } from "@/lib/reviews/reasons";

export type AdminReview = {
  id: string;
  shopName: string;
  shopSlug: string | null;
  reviewerName: string;
  reviewerUsername: string | null;
  hasReviewer: boolean;
  rating: number;
  body: string | null;
  createdAt: string;
  ownerSelf: boolean;
  reports: { reason: string; details: string | null; reporterName: string; createdAt: string }[];
};

export type RemovedReview = {
  id: string;
  shopName: string;
  reviewerName: string;
  rating: number;
  body: string | null;
  reason: string;
  messaged: boolean;
  removedBy: string;
  restored: boolean;
  createdAt: string;
};

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function Stars({ n }: { n: number }) {
  return (
    <span className="flex shrink-0">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={"h-3.5 w-3.5 " + (i <= n ? "fill-amber-400 text-amber-400" : "text-ocean-600")} />
      ))}
    </span>
  );
}

async function post(payload: Record<string, unknown>) {
  const res = await fetch("/api/admin/reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong.");
  return data as { ok: boolean; messaged?: boolean };
}

function ReviewCard({ r, onDone }: { r: AdminReview; onDone: (id: string, note: string) => void }) {
  const firstName = r.reviewerName.split(" ")[0] || r.reviewerName;
  // Start on the most likely reason: owner self-review, or what reporters picked most.
  const guess =
    (r.ownerSelf && "owner_self") ||
    r.reports
      .map((x) => x.reason)
      .sort((a, b) => r.reports.filter((x) => x.reason === b).length - r.reports.filter((x) => x.reason === a).length)[0] ||
    "other";
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(guess);
  const template = (key: string) => fillMessage(REVIEW_REASONS.find((x) => x.key === key)?.message ?? "", firstName, r.shopName);
  const [message, setMessage] = useState(() => template(guess));
  const [send, setSend] = useState(r.hasReviewer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pickReason(key: string) {
    setReason(key);
    setMessage(template(key));
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const data = await post({ action: "remove", reviewId: r.id, reason, message, sendMessage: send });
      onDone(r.id, data.messaged ? "Removed and messaged the reviewer." : "Removed.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  async function keep() {
    setBusy(true);
    setError(null);
    try {
      await post({ action: "keep", reviewId: r.id });
      onDone(r.id, "Kept. Reporters were told it stays up.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium text-white">{r.reviewerName}</span>
        {r.reviewerUsername && <span className="text-ocean-500">@{r.reviewerUsername}</span>}
        <Stars n={r.rating} />
        <span className="text-ocean-500">on</span>
        {r.shopSlug ? (
          <Link
            href={`/stores/${r.shopSlug}?tab=reviews`}
            target="_blank"
            className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200"
          >
            {r.shopName} <ExternalLink className="h-3 w-3" />
          </Link>
        ) : (
          <span className="text-ocean-300">{r.shopName}</span>
        )}
        <span className="ml-auto text-xs text-ocean-500">{when(r.createdAt)}</span>
      </div>

      {(r.ownerSelf || r.reports.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {r.ownerSelf && (
            <span className="inline-flex items-center gap-1 rounded-full border border-coral-400/40 bg-coral-500/10 px-2 py-0.5 text-xs text-coral-300">
              <UserX className="h-3 w-3" /> Posted by the shop&apos;s owner
            </span>
          )}
          {r.reports.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-200">
              <Flag className="h-3 w-3" /> Reported {r.reports.length === 1 ? "once" : `${r.reports.length} times`}
            </span>
          )}
        </div>
      )}

      {r.body ? (
        <p className="mt-2 whitespace-pre-wrap text-sm text-ocean-200">{r.body}</p>
      ) : (
        <p className="mt-2 text-sm italic text-ocean-500">Stars only, no words.</p>
      )}

      {r.reports.length > 0 && (
        <ul className="mt-3 space-y-1 border-l-2 border-amber-500/30 pl-3 text-xs text-ocean-300">
          {r.reports.map((rep, i) => (
            <li key={i}>
              <span className="text-amber-200">{reasonLabel(rep.reason)}</span> · {rep.reporterName}, {when(rep.createdAt)}
              {rep.details && <span className="block text-ocean-400">&ldquo;{rep.details}&rdquo;</span>}
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3">
          <label className="mb-1 block text-xs font-medium text-ocean-300">Why it&apos;s coming down</label>
          <select
            value={reason}
            onChange={(e) => pickReason(e.target.value)}
            className="mb-3 w-full rounded-lg border border-white/10 bg-ocean-950 px-3 py-2 text-base text-white focus:border-emerald-500/40 focus:outline-none sm:text-sm"
          >
            {REVIEW_REASONS.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
          <label className="mb-2 flex items-center gap-2 text-sm text-ocean-200">
            <input
              type="checkbox"
              checked={send}
              disabled={!r.hasReviewer}
              onChange={(e) => setSend(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <MessageSquare className="h-3.5 w-3.5 text-emerald-300" />
            Message {firstName} from the Underground Aquarium account
          </label>
          {send && (
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              maxLength={4000}
              className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-base text-white focus:border-emerald-500/40 focus:outline-none sm:text-sm"
            />
          )}
          {error && <p className="mt-2 text-xs text-coral-300">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button
              onClick={remove}
              disabled={busy || (send && !message.trim())}
              className="inline-flex items-center gap-1.5 rounded-lg bg-coral-500 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-coral-400 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              Remove review
            </button>
            <button
              onClick={() => setOpen(false)}
              disabled={busy}
              className="rounded-lg border border-white/10 px-3.5 py-1.5 text-sm text-ocean-300 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-coral-400/40 bg-coral-500/10 px-3 py-1.5 text-xs font-medium text-coral-300 hover:bg-coral-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove…
          </button>
          {r.reports.length > 0 && (
            <button
              onClick={keep}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" /> Keep it up
            </button>
          )}
          {error && <p className="w-full text-xs text-coral-300">{error}</p>}
        </div>
      )}
    </div>
  );
}

export default function AdminReviewsList({
  needsLook,
  recent,
  removed,
  searched,
  waitingOnly = false,
}: {
  needsLook: AdminReview[];
  recent: AdminReview[];
  removed: RemovedReview[];
  searched: string;
  /** Just the ones to decide, with no headings, for the Reports page. */
  waitingOnly?: boolean;
}) {
  const router = useRouter();
  const [gone, setGone] = useState<Record<string, string>>({});
  const [restoring, setRestoring] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const done = (id: string, note: string) => {
    setGone((g) => ({ ...g, [id]: note }));
    router.refresh();
  };

  async function restore(id: string) {
    if (!confirm("Put this review back on the shop page? The reviewer isn't messaged.")) return;
    setRestoring(id);
    setRestoreError(null);
    try {
      await post({ action: "restore", removalId: id });
      router.refresh();
    } catch (e) {
      setRestoreError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setRestoring(null);
    }
  }

  const list = (items: AdminReview[]) =>
    items.map((r) =>
      gone[r.id] ? (
        <p key={r.id} className="rounded-2xl border border-ocean-800/60 px-4 py-3 text-sm text-emerald-300">
          <Check className="mr-1 inline h-4 w-4" /> {gone[r.id]}
        </p>
      ) : (
        <ReviewCard key={r.id} r={r} onDone={done} />
      )
    );

  if (waitingOnly) return <div className="space-y-3">{list(needsLook)}</div>;

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 font-display text-xl text-white">Needs a look ({needsLook.length})</h2>
        {needsLook.length ? (
          <div className="space-y-3">{list(needsLook)}</div>
        ) : (
          <p className="text-sm text-ocean-400">All caught up. No reported reviews and no owner self-reviews.</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl text-white">
          {searched ? `Reviews for shops matching “${searched}”` : "Latest reviews"}
        </h2>
        {recent.length ? (
          <div className="space-y-3">{list(recent)}</div>
        ) : (
          <p className="text-sm text-ocean-400">{searched ? "No reviews found for that search." : "No reviews yet."}</p>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl text-white">Removed</h2>
        {restoreError && <p className="mb-2 text-xs text-coral-300">{restoreError}</p>}
        {removed.length ? (
          <div className="space-y-2">
            {removed.map((r) => (
              <div key={r.id} className="rounded-2xl border border-ocean-800/60 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-white">{r.reviewerName}</span>
                  <Stars n={r.rating} />
                  <span className="text-ocean-500">on {r.shopName}</span>
                  <span className="ml-auto text-xs text-ocean-500">{when(r.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-ocean-300">
                  {reasonLabel(r.reason)} · removed by {r.removedBy}
                  {r.messaged ? " · reviewer messaged" : ""}
                </p>
                {r.body && <p className="mt-1 line-clamp-2 text-xs text-ocean-400">{r.body}</p>}
                {r.restored ? (
                  <p className="mt-2 text-xs text-emerald-300">Put back</p>
                ) : (
                  <button
                    onClick={() => restore(r.id)}
                    disabled={restoring === r.id}
                    className="mt-2 inline-flex items-center gap-1 text-xs text-ocean-400 hover:text-white disabled:opacity-50"
                  >
                    <Undo2 className="h-3.5 w-3.5" /> Put it back
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ocean-400">Nothing removed yet.</p>
        )}
      </section>
    </div>
  );
}
