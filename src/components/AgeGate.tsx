"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ageFromYear, MIN_AGE, AGE_ASK_FROM } from "@/lib/age/rules";

/**
 * Asks new members once: "Are you 18 or older?" Yes is all most people see
 * (nothing else is stored). No asks for the birth year, then never again. Accounts made
 * before AGE_ASK_FROM are never asked and keep full access. New sign-ups
 * (email, Google or Apple) all land here, so the sign-in pages don't change. The year goes in member_ages, a
 * private table only the member can read. Under 13 isn't saved at all: they're
 * signed out with a note, since the site is for 13 and up.
 */
export default function AgeGate() {
  const pathname = usePathname() || "";
  const [supabase] = useState(() => createClient());
  const [userId, setUserId] = useState<string | null>(null);
  const [needed, setNeeded] = useState(false);
  const [year, setYear] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tooYoung, setTooYoung] = useState(false);
  const [askYear, setAskYear] = useState(false);

  const years = useMemo(() => {
    const now = new Date().getFullYear();
    return Array.from({ length: 100 }, (_, i) => now - 5 - i);
  }, []);

  useEffect(() => {
    let live = true;
    supabase.auth.getUser().then(async ({ data }) => {
      const id = data.user?.id;
      if (!id || !live) return;
      // Existing accounts aren't affected.
      if (!data.user?.created_at || new Date(data.user.created_at) < new Date(AGE_ASK_FROM)) return;
      const { data: row, error: err } = await supabase.from("member_ages").select("user_id").eq("user_id", id).maybeSingle();
      // Table not there yet, or any read problem: never block the site over it.
      if (!live || err) return;
      setUserId(id);
      setNeeded(!row);
    });
    return () => {
      live = false;
    };
  }, [supabase, pathname]);

  // "Yes, I'm 18 or older": no birth year is stored at all.
  async function saveAdult() {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from("member_ages").insert({ user_id: userId, birth_year: null });
    setBusy(false);
    if (err && !/duplicate/i.test(err.message)) {
      setError("Couldn't save that. Try again.");
      return;
    }
    setNeeded(false);
  }

  async function save() {
    const y = Number(year);
    if (!y) {
      setError("Pick the year you were born.");
      return;
    }
    const age = ageFromYear(y) ?? 0;
    if (age < MIN_AGE) {
      setTooYoung(true);
      await supabase.auth.signOut();
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from("member_ages").insert({ user_id: userId, birth_year: y });
    setBusy(false);
    if (err && !/duplicate/i.test(err.message)) {
      setError("Couldn't save that. Try again.");
      return;
    }
    setNeeded(false);
    // Pages that show posting forms read this on load.
    window.location.reload();
  }

  if (tooYoung) {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-ocean-950/95 p-6 backdrop-blur">
        <div className="max-w-sm rounded-2xl border border-white/10 bg-ocean-900 p-6 text-center">
          <h2 className="font-display text-2xl text-white">Come back at 13</h2>
          <p className="mt-2 text-sm text-ocean-300">
            Underground Aquarium accounts are for ages 13 and up. You can still read care guides and use the tools without an
            account.
          </p>
          <button
            type="button"
            onClick={() => window.location.assign("/")}
            className="mt-5 w-full rounded-xl bg-emerald-500 py-3 font-semibold text-ocean-950"
          >
            OK
          </button>
        </div>
      </div>
    );
  }

  if (!needed || !userId) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-ocean-950/90 p-6 backdrop-blur" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-ocean-900 p-6">
        <h2 className="font-display text-2xl text-white">One quick thing</h2>
        {!askYear ? (
          <>
            <p className="mt-2 text-sm text-ocean-300">Are you 18 or older?</p>
            {error && <p className="mt-2 text-sm text-coral-400">{error}</p>}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={saveAdult}
                disabled={busy}
                className="rounded-xl bg-emerald-500 py-3 font-semibold text-ocean-950 disabled:opacity-50"
              >
                {busy ? "Saving..." : "Yes"}
              </button>
              <button
                type="button"
                onClick={() => setAskYear(true)}
                disabled={busy}
                className="rounded-xl border border-white/15 py-3 font-semibold text-white disabled:opacity-50"
              >
                No
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-ocean-300">
              What year were you born? We only ask once, and nobody else can see it.
            </p>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="mt-4 w-full rounded-xl border border-ocean-700 bg-ocean-950 px-3 py-3 text-base text-white"
              aria-label="Birth year"
            >
              <option value="">Birth year</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            {error && <p className="mt-2 text-sm text-coral-400">{error}</p>}
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="mt-4 w-full rounded-xl bg-emerald-500 py-3 font-semibold text-ocean-950 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Continue"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
