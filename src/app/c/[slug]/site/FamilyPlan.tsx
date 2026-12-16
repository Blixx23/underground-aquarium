"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus, Users, X } from "lucide-react";
import type { FamilyInvite, FamilyPerson } from "@/lib/clubs/family";

/** The main member's family plan: who's on it, and adding people. Or, for someone on it, leaving. */

const INPUT =
  "min-h-[44px] w-full rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-sm text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";

async function call(payload: Record<string, unknown>) {
  const res = await fetch("/api/clubs/family", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Something went wrong.");
}

export default function FamilyPlan({
  clubId,
  max,
  people,
  invites,
  onPlanOf,
}: {
  clubId: string;
  max: number;
  people: FamilyPerson[];
  invites: FamilyInvite[];
  /** Set when the viewer is on someone else's plan: that person's name. */
  onPlanOf?: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "account" | "name">("none");
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const used = 1 + people.length + invites.length;

  async function run(key: string, payload: Record<string, unknown>, done?: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      await call(payload);
      if (done) setNotice(done);
      setUsername("");
      setName("");
      setEmail("");
      setMode("none");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  if (onPlanOf) {
    return (
      <div className="mt-3 rounded-xl border border-ocean-800/60 p-3 text-sm">
        <p className="text-ocean-200">
          <Users className="mr-1 inline h-4 w-4 text-emerald-300" /> You&apos;re on {onPlanOf}&apos;s family plan, so
          you&apos;re covered.
        </p>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => {
            if (window.confirm("Leave this family plan? You'd need your own membership to stay in the club.")) run("leave", { action: "leave", clubId });
          }}
          className="mt-2 text-xs text-ocean-400 hover:text-coral-400"
        >
          Leave the family plan
        </button>
        {error && <p className="mt-2 text-coral-400">{error}</p>}
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-ocean-800/60 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="font-medium text-white">Your family plan</h3>
        <span className="text-xs text-ocean-400">
          {used} of {max} people
        </span>
      </div>
      <ul className="mt-2 space-y-1.5 text-sm">
        <li className="text-ocean-300">You (you pay for the plan)</li>
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2">
            <span className="text-ocean-100">
              {p.name}
              {!p.hasAccount && <span className="ml-1 text-xs text-ocean-500">(no account)</span>}
            </span>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                if (window.confirm(`Take ${p.name} off your plan?`)) run(`r-${p.id}`, { action: "remove", memberId: p.id });
              }}
              className="p-1 text-ocean-500 hover:text-coral-400"
              aria-label={`Remove ${p.name}`}
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
        {invites.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-2">
            <span className="text-ocean-400">{i.name} (invite sent, waiting for them to say yes)</span>
            <button type="button" disabled={!!busy} onClick={() => run(`c-${i.id}`, { action: "cancel", inviteId: i.id })} className="text-xs text-ocean-500 hover:text-coral-400">
              Cancel
            </button>
          </li>
        ))}
      </ul>

      {used < max && mode === "none" && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode("account")} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-500/40 px-3 text-sm text-emerald-300 hover:bg-emerald-500/10">
            <UserPlus className="h-4 w-4" /> Add someone with an account
          </button>
          <button type="button" onClick={() => setMode("name")} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-ocean-700/60 px-3 text-sm text-ocean-200 hover:bg-ocean-800/40">
            <UserPlus className="h-4 w-4" /> Add someone by name
          </button>
        </div>
      )}
      {mode === "account" && (
        <div className="mt-3 space-y-2">
          <input className={INPUT} value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Their username, like @dana" />
          <p className="text-xs text-ocean-400">They get an invite and join once they say yes.</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!!busy || !username.trim()}
              onClick={() => run("invite", { action: "invite", clubId, username }, "Invite sent. They'll join once they say yes.")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              {busy === "invite" && <Loader2 className="h-4 w-4 animate-spin" />} Send invite
            </button>
            <button type="button" onClick={() => setMode("none")} className="px-2 text-sm text-ocean-400">
              Cancel
            </button>
          </div>
        </div>
      )}
      {mode === "name" && (
        <div className="mt-3 space-y-2">
          <input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Their name" />
          <input className={INPUT} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their email (optional, links them if they sign up later)" />
          <p className="text-xs text-ocean-400">For kids or anyone without an account. They show on the club&apos;s roster but can&apos;t post or bid.</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!!busy || !name.trim()}
              onClick={() => run("add", { action: "add_name", clubId, name, email }, "Added to your plan.")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm text-white hover:bg-emerald-500 disabled:opacity-40"
            >
              {busy === "add" && <Loader2 className="h-4 w-4 animate-spin" />} Add
            </button>
            <button type="button" onClick={() => setMode("none")} className="px-2 text-sm text-ocean-400">
              Cancel
            </button>
          </div>
        </div>
      )}
      {notice && <p className="mt-2 text-sm text-emerald-300">{notice}</p>}
      {error && <p className="mt-2 text-sm text-coral-400">{error}</p>}
    </div>
  );
}
