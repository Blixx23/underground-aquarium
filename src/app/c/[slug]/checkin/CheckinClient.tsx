"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, Loader2 } from "lucide-react";

export type CheckinMeeting = { title: string; when: string; where: string | null };

/**
 * The member's side of meeting check-in: one tap. The code on the screen changes every
 * 30 seconds, so a photo of it sent to someone at home stops working within about 2 minutes.
 */
export default function CheckinClient({
  sessionId,
  code,
  clubSlug = null,
  meeting = null,
  closed = null,
}: {
  sessionId: string;
  code: string;
  /** Set when the link came from the printed poster, which has no code in it. */
  clubSlug?: string | null;
  /** The scheduled meeting they're checking in to. */
  meeting?: CheckinMeeting | null;
  /** Set when no check-in is open: a line about the next meeting, or "" when there isn't one. */
  closed?: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ clubName: string; clubSlug: string; justVerified: boolean } | null>(null);

  async function checkIn() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(clubSlug ? { action: "checkin_poster", clubSlug } : { action: "checkin", sessionId, code }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't check you in. Try scanning again.");
      setDone(j);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't check you in. Try scanning again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen px-4 pb-28 pt-28">
      <div className="mx-auto max-w-md rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-6 text-center">
        {done ? (
          <>
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-300" />
            <h1 className="mt-3 font-serif font-semibold text-2xl text-white">You&apos;re checked in</h1>
            <p className="mt-1 text-ocean-300">{meeting ? `${meeting.title}, ${done.clubName}. Thanks for coming.` : `Thanks for coming to ${done.clubName}.`}</p>
            {done.justVerified && (
              <p className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-300">
                <BadgeCheck className="h-4 w-4" /> That made 10. Your club is now Verified!
              </p>
            )}
            <Link
              href={`/c/${done.clubSlug}`}
              className="mt-6 flex min-h-[48px] items-center justify-center rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500"
            >
              Go to the club page
            </Link>
          </>
        ) : closed !== null ? (
          <>
            <h1 className="font-serif font-semibold text-2xl text-white">Check-in isn&apos;t open</h1>
            <p className="mt-2 text-sm text-ocean-300">
              An officer opens it at the start of the meeting. Scan again then. {closed}
            </p>
          </>
        ) : (
          <>
            <h1 className="font-serif font-semibold text-2xl text-white">
              {meeting ? meeting.title : "Check in to the meeting"}
            </h1>
            {meeting && (
              <p className="mt-1 text-sm text-emerald-300">
                {meeting.when}
                {meeting.where ? ` · ${meeting.where}` : ""}
              </p>
            )}
            <p className="mt-2 text-sm text-ocean-300">Tap below and you&apos;re on this meeting&apos;s attendance list.</p>
            <button
              type="button"
              onClick={checkIn}
              disabled={busy || (!clubSlug && (!sessionId || !code))}
              className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <CheckCircle2 className="h-5 w-5" />} Check in
            </button>
            {!clubSlug && (!sessionId || !code) && (
              <p className="mt-4 text-sm text-coral-400">This link is missing its code. Scan the code on the screen again.</p>
            )}
            {error && <p className="mt-4 text-sm text-coral-400">{error}</p>}
          </>
        )}
      </div>
    </main>
  );
}
