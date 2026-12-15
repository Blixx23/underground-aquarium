"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { BadgeCheck, Expand, Loader2, MapPin, QrCode, Square } from "lucide-react";

/**
 * Club HQ: meeting check-in. The officer shows a QR code that changes every 30 seconds;
 * members scan it with their own phones. Doubles as the club's attendance list, and
 * 10 members at one meeting earns the Verified badge.
 */

export type CheckinHistory = { id: string; openedAt: string; count: number };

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

function where(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  });
}

export default function CheckinPanel({
  clubId,
  clubSlug,
  openSessionId,
  history,
  verified,
  verifyAt,
}: {
  clubId: string;
  clubSlug: string;
  openSessionId: string | null;
  history: CheckinHistory[];
  verified: boolean;
  verifyAt: number;
}) {
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string | null>(openSessionId);
  const [status, setStatus] = useState<Status | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [useLocation, setUseLocation] = useState(true);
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

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const spot = useLocation ? await where() : null;
      const j = (await call({ action: "start", clubId, lat: spot?.lat ?? null, lng: spot?.lng ?? null })) as {
        sessionId: string;
      };
      setSessionId(j.sessionId);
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
        At a meeting, start check-in and put the code on a screen or hold up your phone. Members scan it with their
        own phones. You get an attendance list, and when {verifyAt} members check in at one meeting, your club gets
        the Verified badge.
      </p>

      {verified && (
        <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm text-emerald-300">
          <BadgeCheck className="h-4 w-4" /> Your club is Verified.
        </p>
      )}

      {!sessionId ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={start}
            disabled={busy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />} Start check-in
          </button>
          <label className="inline-flex items-center gap-2 text-sm text-ocean-300">
            <input type="checkbox" checked={useLocation} onChange={(e) => setUseLocation(e.target.checked)} className="accent-emerald-500" />
            <MapPin className="h-3.5 w-3.5" /> Use my rough location to see who&apos;s really here
          </label>
        </div>
      ) : (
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
              <span className="font-display text-2xl text-white">{count}</span> checked in
              {!verified && count < verifyAt ? ` · ${verifyAt - count} more for Verified` : ""}
            </p>
            <ul className="max-h-72 space-y-1.5 overflow-y-auto text-sm">
              {(status?.checkins ?? []).map((c, i) => (
                <li key={`${c.name}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-ocean-950/50 px-3 py-1.5">
                  <span className="truncate text-ocean-100">{c.name}</span>
                  <span className="shrink-0 text-xs text-ocean-400">
                    {c.near === true ? "Here" : c.near === false ? "Not nearby" : "No location"} ·{" "}
                    {new Date(c.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-coral-400">{error}</p>}

      {history.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-ocean-200">Past meetings</h3>
          <ul className="space-y-1 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex justify-between rounded-lg bg-ocean-950/40 px-3 py-1.5 text-ocean-300">
                <span>
                  {new Date(h.openedAt).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                </span>
                <span>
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
