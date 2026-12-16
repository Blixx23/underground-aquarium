"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Clock } from "lucide-react";

/** Club HQ: how posting works in the club feed, and posts waiting for an officer. */
export default function FeedPanel({
  clubId,
  clubSlug,
  postApproval,
  officersPostOnly,
  joinApproval,
  pending,
}: {
  clubId: string;
  clubSlug: string;
  postApproval: boolean;
  officersPostOnly: boolean;
  joinApproval: boolean;
  pending: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function set(key: "post_approval" | "officers_post_only" | "join_approval", value: boolean) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/clubs/features", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clubId, [key]: value }),
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) setError(j.error || "Couldn't save that.");
    else router.refresh();
  }

  const row = "flex items-start gap-3 rounded-xl border border-ocean-800/60 p-3";
  return (
    <div className="space-y-3">
      {pending > 0 && (
        <Link
          href={`/c/${clubSlug}`}
          className="flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 text-sm text-amber-100 hover:bg-amber-500/15"
        >
          <Clock className="h-4 w-4" /> {pending} {pending === 1 ? "post is" : "posts are"} waiting for your OK. They&apos;re at the top of
          your club&apos;s Home tab.
        </Link>
      )}
      <label className={row}>
        <input type="checkbox" className="mt-1 accent-emerald-500" disabled={busy} checked={postApproval} onChange={(e) => set("post_approval", e.target.checked)} />
        <span>
          <span className="block text-white">Members&apos; posts need an officer&apos;s OK</span>
          <span className="block text-sm text-ocean-400">New posts from members wait until an officer approves them. Officers&apos; posts go up right away.</span>
        </span>
      </label>
      <label className={row}>
        <input type="checkbox" className="mt-1 accent-emerald-500" disabled={busy} checked={officersPostOnly} onChange={(e) => set("officers_post_only", e.target.checked)} />
        <span>
          <span className="block text-white">Only officers can start posts</span>
          <span className="block text-sm text-ocean-400">Turns the feed into an announcements board. Members can still like and comment.</span>
        </span>
      </label>
      <label className={row}>
        <input type="checkbox" className="mt-1 accent-emerald-500" disabled={busy} checked={joinApproval} onChange={(e) => set("join_approval", e.target.checked)} />
        <span>
          <span className="block text-white">New members need an officer&apos;s OK</span>
          <span className="block text-sm text-ocean-400">
            People tap Ask to join, and you OK them under Member requests. Off: anyone can join with one tap.
          </span>
        </span>
      </label>
      {error && <p className="text-sm text-coral-400">{error}</p>}
    </div>
  );
}
