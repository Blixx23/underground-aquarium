"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import ClubEvents, { type ClubEvent } from "../ClubEvents";
import { BadgeCheck, Expand, Loader2, Square } from "lucide-react";

/**
 * Club HQ: meetings. Officers schedule them here, then start check-in for the one that's
 * happening. The officer shows a QR code that changes every 30 seconds;
 * members scan it with their own phones. Doubles as the club's attendance list, and
 * 10 members at one meeting earns the Verified badge.
 */

export type CheckinHistory = { id: string; openedAt: string; count: number; title: string | null };

type Status = {
  open: boolean;
  code: string | null;
  secondsLeft: number;
  verified: boolean;
  checkins: { name: string; near: boolean | null; at: string }[];
};

async function call(payload: Record<string, unknown>) {
  const res = await fetch("/api/clubs/checkin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((j as { error?: string }).error || "Something went wrong. Try again.");
  return j;
}

export default function CheckinPanel({
  clubId,
  clubSlug,
  userId,
  meetings,
  isTest,
  openSessionId,
  openTitle,
  history,
  verified,
  verifyAt,
}: {
  clubId: string;
  clubSlug: string;
  userId: string;
  meetings: ClubEvent[];
  isTest: boolean;
  openSessionId: string | null;
  /** The meeting check-in is open for, if it was a scheduled one. */
  openTitle: string | null;
  history: CheckinHistory[];
  verified: boolean;
  verifyAt: number;
}) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string | null>(openSessionId);
  const [title, setTitle] = useState<string | null>(openTitle);
  const [status, setStatus] = useState<Status | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const qrBox = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    if (!sessionId) return;
    try {
      const s = (await call({ action: "status", sessionId })) as Status;
      setStatus(s);
      setTick(s.secondsLeft);
      if (!s.open) {
        setSessionId(null);
        setQr(null);
        router.refresh();
        return;
      }
      if (s.code) {
        const url = `${window.location.origin}/c/${clubSlug}/checkin?s=${sessionId}&c=${s.code}`;
        setQr(await QRCode.toDataURL(url, { width: 640, margin: 1, errorCorrectionLevel: "M" }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load check-in.");
    }
  }, [sessionId, clubSlug, router]);

  // Poll while open: new code each window, new names as people scan.
  useEffect(() => {
    if (!sessionId) return;
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [sessionId, refresh]);

  // Countdown between polls.
  useEffect(() => {
    if (!sessionId) return;
    const t = setInterval(() => setTick((n) => (n > 1 ? n - 1 : n)), 1000);
    return () => clearInterval(t);
  }, [sessionId]);

  async function start(meeting?: ClubEvent) {
    setBusy(true);
    setError(null);
    try {
      const j = (await call({ action: "start", clubId, eventId: meeting?.id ?? null })) as {
        sessionId: string;
      };
      setTitle(meeting?.title ?? null);
      setStatus(null);
      setQr(null);
      setSessionId(j.sessionId);
      // The code sits above the list, so bring it into view once it has drawn.
      setTimeout(() => qrBox.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start check-in.");
    } finally {
      setBusy(false);
    }
  }

  async function end() {
    if (!sessionId) return;
    setBusy(true);
    try {
      await call({ action: "close", sessionId });
      setSessionId(null);
      setStatus(null);
      setQr(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't end check-in.");
    } finally {
      setBusy(false);
    }
  }

  const count = status?.checkins.length ?? 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-ocean-400">
        Schedule your meetings here. The next one shows on your club page. On the day, tap Start check-in on that
        meeting and put the code on a screen. Members scan it and land on that meeting&apos;s attendance list. When{" "}
        {verifyAt} members check in at one meeting, your club gets the Verified badge.
      </p>

      {verified && (
        <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-300">
          <BadgeCheck className="h-4 w-4" /> Your club is Verified.
        </p>
      )}

      {sessionId && (
        <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <p className="text-sm text-emerald-200">
            Check-in is open for <span className="font-medium text-white">{title ?? "an unscheduled meeting"}</span>
          </p>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div ref={qrBox} className="flex flex-col items-center justify-center rounded-2xl bg-white p-4">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="Check-in code" className="aspect-square w-full max-w-[420px]" />
              ) : (
                <Loader2 className="my-24 h-8 w-8 animate-spin text-ocean-700" />
              )}
              <p className="mt-2 text-center text-sm font-medium text-ocean-900">
                Scan with your phone camera to check in. Code changes in {tick}s.
              </p>
            </div>
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => qrBox.current?.requestFullscreen?.()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-ocean-700 px-3 text-sm text-white hover:bg-ocean-600"
                >
                  <Expand className="h-4 w-4" /> Full screen
                </button>
                <button
                  type="button"
                  onClick={end}
                  disabled={busy}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-coral-500/90 px-3 text-sm text-white hover:bg-coral-500 disabled:opacity-50"
                >
                  <Square className="h-4 w-4" /> End check-in
                </button>
              </div>
              <p className="text-sm text-ocean-200">
                <span className="font-serif font-semibold text-2xl text-white">{count}</span> checked in
                {!verified && count < verifyAt ? ` · ${verifyAt - count} more for Verified` : ""}
              </p>
              <ul className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
                {(status?.checkins ?? []).map((c, i) => (
                  <li key={`${c.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-ocean-950/50 px-3 py-1.5">
                    <span className="truncate text-ocean-100">{c.name}</span>
                    <span className="shrink-0 text-xs text-ocean-400">
                      {new Date(c.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-coral-400">{error}</p>}

      <div>
        <h3 className="mb-2 font-serif font-semibold text-white">Upcoming meetings and events</h3>
        <ClubEvents
          clubId={clubId}
          isOfficer
          userId={userId}
          initialEvents={meetings}
          isTest={isTest}
          addLabel="Schedule a meeting"
          onCheckIn={sessionId ? undefined : start}
          checkInBusy={busy}
        />
        {!sessionId && (
          <p className="mt-3 text-sm text-ocean-400">
            Start check-in shows up on a meeting the day it happens. Meeting without one on the calendar?{" "}
            <button
              type="button"
              onClick={() => start()}
              disabled={busy}
              className="text-ocean-200 underline underline-offset-2 hover:text-white disabled:opacity-50"
            >
              Start an unscheduled check-in
            </button>
          </p>
        )}
      </div>

      {history.length > 0 && (
        <div>
          <h3 className="mb-2 font-serif font-semibold text-white">Past attendance</h3>
          <ul className="space-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex justify-between gap-3 rounded-lg bg-ocean-950/40 px-3 py-1.5 text-ocean-300">
                <span className="min-w-0 truncate">
                  <span className="text-ocean-100">{h.title ?? "Meeting"}</span> ·{" "}
                  {new Date(h.openedAt).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                </span>
                <span className="shrink-0">
                  {h.count} {h.count === 1 ? "member" : "members"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
