"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2 } from "lucide-react";
import { CLUB_BTN, CLUB_INPUT } from "@/lib/clubs/ui";

type Match = { name: string; city: string | null; href: string; claimed: boolean };

export default function AddClub({ states, signedIn }: { states: { code: string; name: string }[]; signedIn: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [role, setRole] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<{ list: Match[]; exact: boolean } | null>(null);

  if (!signedIn) {
    return (
      <Link href="/login?next=%2Fclubs%2Fadd" className={`${CLUB_BTN} w-full`}>
        Sign in to add your club
      </Link>
    );
  }

  async function send(notListed: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/clubs/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, city, state, role, notListed }),
      });
      const j = (await res.json().catch(() => ({}))) as { slug?: string; error?: string; matches?: Match[]; exact?: boolean };
      if (j.matches?.length) {
        setMatches({ list: j.matches, exact: !!j.exact });
        setBusy(false);
        return;
      }
      if (!res.ok || !j.slug) throw new Error(j.error || "Couldn't add the club. Try again.");
      router.push(`/c/${j.slug}/admin`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't add the club. Try again.");
      setBusy(false);
    }
  }

  const ready = name.trim().length > 3 && city.trim() && state && role.trim() && confirm;
  const change = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    set(e.target.value);
    setMatches(null);
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !busy) send(false);
      }}
    >
      <label className="block text-sm text-ocean-300">
        Club name
        <input value={name} onChange={change(setName)} maxLength={80} placeholder="Placer County Aquarium Society" className={`${CLUB_INPUT} mt-1`} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm text-ocean-300">
          Town you meet in
          <input value={city} onChange={change(setCity)} maxLength={60} className={`${CLUB_INPUT} mt-1`} />
        </label>
        <label className="block text-sm text-ocean-300">
          State
          <select value={state} onChange={change(setState)} className={`${CLUB_INPUT} mt-1`}>
            <option value="">Pick a state</option>
            {states.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm text-ocean-300">
        Your role in the club
        <input value={role} onChange={(e) => setRole(e.target.value)} maxLength={60} placeholder="President, secretary, auction chair..." className={`${CLUB_INPUT} mt-1`} />
      </label>
      <label className="flex items-start gap-2 text-sm text-ocean-200">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1 accent-emerald-500" />
        I&apos;m 18 or older, I help run this club, and I&apos;m setting up its page for the club.
      </label>

      {matches ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
          <p className="font-medium text-amber-200">{matches.exact ? "That club is already on our list" : "Is it one of these?"}</p>
          <ul className="mt-2 space-y-2">
            {matches.list.map((m) => (
              <li key={m.href}>
                <Link href={m.href} className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-ocean-800/60 bg-ocean-950/60 px-3 text-sm text-white hover:border-emerald-500/40">
                  <span className="min-w-0">
                    <span className="block truncate">{m.name}</span>
                    <span className="block text-xs text-ocean-400">{[m.city, m.claimed ? "Already here" : "Open it to claim it"].filter(Boolean).join(" · ")}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ocean-400" />
                </Link>
              </li>
            ))}
          </ul>
          {!matches.exact && (
            <button type="button" disabled={busy} onClick={() => send(true)} className={`${CLUB_BTN} mt-3 w-full`}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} No, add mine
            </button>
          )}
        </div>
      ) : (
        <button type="submit" disabled={busy || !ready} className={`${CLUB_BTN} w-full`}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Add my club
        </button>
      )}
      {error && <p className="text-sm text-coral-400">{error}</p>}
      <p className="text-xs text-ocean-400">
        Your page opens right away. It shows in the club directory after we&apos;ve had a quick look.
      </p>
    </form>
  );
}
