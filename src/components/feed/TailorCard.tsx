"use client";

import { useEffect, useState } from "react";
import { Loader2, Sparkles, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/**
 * "Make it yours": a few optional taps (name if missing, freshwater or salt,
 * experience, ZIP) shown once at the top of the feed. Answers are private
 * (member_prefs, only the member and admins can read them) and are used to
 * point people at local shops, the right guides and the right gear.
 * "Skip" hides it for good.
 */

type Water = "fresh" | "salt" | "both";
type Exp = "new" | "some" | "expert";

const WATER: { v: Water; label: string }[] = [
  { v: "fresh", label: "Freshwater" },
  { v: "salt", label: "Saltwater" },
  { v: "both", label: "Both" },
];
const EXP: { v: Exp; label: string }[] = [
  { v: "new", label: "Just starting" },
  { v: "some", label: "A few years" },
  { v: "expert", label: "Seasoned pro" },
];

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
        on ? "border-emerald-400 bg-emerald-500/20 text-emerald-100" : "border-ocean-600/60 text-ocean-200 hover:bg-white/5"
      }`}
    >
      {children}
    </button>
  );
}

export default function TailorCard({ userId }: { userId: string }) {
  const [supabase] = useState(() => createClient());
  const [show, setShow] = useState(false);
  const [needName, setNeedName] = useState(false);
  const [name, setName] = useState("");
  const [water, setWater] = useState<Water | null>(null);
  const [exp, setExp] = useState<Exp | null>(null);
  const [zip, setZip] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("member_prefs").select("answered_at, skipped_at").eq("user_id", userId).maybeSingle(),
      supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    ]).then(([prefs, prof]) => {
      if (!active || prefs.error) return;
      if (prefs.data?.answered_at || prefs.data?.skipped_at) return;
      setNeedName(!(prof.data?.full_name ?? "").trim());
      setShow(true);
    });
    return () => {
      active = false;
    };
  }, [supabase, userId]);

  async function save(skip: boolean) {
    setError(null);
    const z = zip.trim();
    if (!skip && z && !/^\d{5}$/.test(z)) {
      setError("ZIP codes are 5 numbers.");
      return;
    }
    setBusy(true);
    const now = new Date().toISOString();
    const row: Record<string, unknown> = skip
      ? { user_id: userId, skipped_at: now, updated_at: now }
      : { user_id: userId, zip: z || null, water_type: water, experience: exp, answered_at: now, updated_at: now };
    const { error: e } = await supabase.from("member_prefs").upsert(row, { onConflict: "user_id" });
    if (!e && !skip && needName && name.trim()) {
      await supabase.from("profiles").update({ full_name: name.trim().slice(0, 80) }).eq("id", userId);
    }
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
        <p className="text-sm text-emerald-100">Thanks! We&apos;ll use that to show you the right shops, guides and gear.</p>
        <button type="button" onClick={() => setShow(false)} aria-label="Close" className="text-emerald-200 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </section>
    );
  }

  const anything = (needName && name.trim()) || water || exp || zip.trim();

  return (
    <section className="relative rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-emerald-500/10 to-ocean-900/60 p-4 shadow-lg shadow-black/30 sm:p-5">
      <button
        type="button"
        onClick={() => save(true)}
        aria-label="Skip"
        className="absolute right-3 top-3 rounded-full p-1.5 text-ocean-400 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="flex items-center gap-2 pr-8 text-[15px] font-semibold text-white">
        <Sparkles className="h-4 w-4 text-emerald-300" />
        Make Underground Aquarium yours
      </p>
      <p className="mt-0.5 text-xs text-ocean-300">A few quick taps so we show you local shops, the right guides and gear. All optional, only you see it.</p>

      <div className="mt-4 space-y-4">
        {needName && (
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ocean-400">Your name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              placeholder="First name or full name"
              maxLength={80}
              className="w-full rounded-xl border border-ocean-700/70 bg-ocean-950/70 px-3.5 py-2.5 text-base text-white placeholder-ocean-500 outline-none focus:border-ocean-400 sm:text-sm"
            />
          </label>
        )}

        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ocean-400">What do you keep?</p>
          <div className="flex flex-wrap gap-2">
            {WATER.map((o) => (
              <Chip key={o.v} on={water === o.v} onClick={() => setWater(water === o.v ? null : o.v)}>
                {o.label}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ocean-400">How long in the hobby?</p>
          <div className="flex flex-wrap gap-2">
            {EXP.map((o) => (
              <Chip key={o.v} on={exp === o.v} onClick={() => setExp(exp === o.v ? null : o.v)}>
                {o.label}
              </Chip>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ocean-400">ZIP code (for local shops and listings)</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            value={zip}
            onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
            placeholder="95747"
            className="w-32 rounded-xl border border-ocean-700/70 bg-ocean-950/70 px-3.5 py-2.5 text-base text-white placeholder-ocean-500 outline-none focus:border-ocean-400 sm:text-sm"
          />
        </label>
      </div>

      {error && <p className="mt-3 text-sm text-coral-300">{error}</p>}

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => save(false)}
          disabled={busy || !anything}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-ocean-950 hover:bg-emerald-400 disabled:opacity-40"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          Save
        </button>
        <button type="button" onClick={() => save(true)} disabled={busy} className="text-sm text-ocean-400 hover:text-white">
          Skip
        </button>
      </div>
    </section>
  );
}
