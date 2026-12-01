"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/**
 * One quick question at the top of the feed: your ZIP, so we can show local
 * shops and listings first. Private (member_prefs: only the member and
 * admins read it). Shown once; Skip or X hides it for good.
 */
export default function TailorCard({ userId }: { userId: string }) {
  const [supabase] = useState(() => createClient());
  const [show, setShow] = useState(false);
  const [zip, setZip] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    supabase
      .from("member_prefs")
      .select("answered_at, skipped_at")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error: e }) => {
        if (!active || e || data?.answered_at || data?.skipped_at) return;
        setShow(true);
      });
    return () => {
      active = false;
    };
  }, [supabase, userId]);

  async function save(skip: boolean) {
    setError(null);
    if (!skip && !/^\d{5}$/.test(zip)) {
      setError("ZIP codes are 5 numbers.");
      return;
    }
    setBusy(true);
    const now = new Date().toISOString();
    const row: Record<string, unknown> = skip
      ? { user_id: userId, skipped_at: now, updated_at: now }
      : { user_id: userId, zip, answered_at: now, updated_at: now };
    const { error: e } = await supabase.from("member_prefs").upsert(row, { onConflict: "user_id" });
    setBusy(false);
    if (e) {
      setError("Couldn't save that. Try again in a moment.");
      return;
    }
    if (skip) setShow(false);
    else setDone(true);
  }

  if (!show) return null;

  if (done) {
    return (
      <section className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
        <p className="text-sm text-emerald-100">Thanks! We&apos;ll show you local shops and listings first.</p>
        <button type="button" onClick={() => setShow(false)} aria-label="Close" className="text-emerald-200 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </section>
    );
  }

  return (
    <section className="relative rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-emerald-500/10 to-ocean-900/60 p-4 shadow-lg shadow-black/30">
      <button
        type="button"
        onClick={() => save(true)}
        aria-label="Skip"
        className="absolute right-3 top-3 rounded-full p-1.5 text-ocean-400 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="flex items-center gap-2 pr-8 text-[15px] font-semibold text-white">
        <MapPin className="h-4 w-4 text-emerald-300" />
        What&apos;s your ZIP code?
      </p>
      <p className="mt-0.5 text-xs text-ocean-300">So we can show you local shops and listings first. Only you see it.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          inputMode="numeric"
          autoComplete="postal-code"
          value={zip}
          onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
          placeholder="95747"
          className="w-28 rounded-xl border border-ocean-700/70 bg-ocean-950/70 px-3.5 py-2.5 text-base text-white placeholder-ocean-500 outline-none focus:border-ocean-400 sm:text-sm"
        />
        <button
          type="submit"
          disabled={busy || zip.length !== 5}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-ocean-950 hover:bg-emerald-400 disabled:opacity-40"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Save
        </button>
        <button type="button" onClick={() => save(true)} disabled={busy} className="ml-1 text-sm text-ocean-400 hover:text-white">
          Skip
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-coral-300">{error}</p>}
    </section>
  );
}
