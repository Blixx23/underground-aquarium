"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Plus } from "lucide-react";
import type { MembershipType } from "@/lib/clubs/membershipTypes";

/** Club HQ: the club's own memberships, each with a price and yearly or lifetime. */

const INPUT =
  "w-full min-h-[40px] rounded-lg border border-ocean-700/60 bg-ocean-950/60 px-2.5 text-sm text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";

async function call(payload: Record<string, unknown>) {
  const res = await fetch("/api/clubs/membership-types", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || "Couldn't save that.");
}

export default function MembershipTypesEditor({ clubId, types }: { clubId: string; types: MembershipType[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const on = types.filter((t) => t.active);
  const off = types.filter((t) => !t.active);

  async function run(payload: Record<string, unknown>) {
    setError(null);
    try {
      await call(payload);
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that.");
      return false;
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ocean-300">
        Offer as many as 6 memberships, like Adult $30 a year, Youth $15 a year, Family $45 a year or Lifetime $300.
        Members pick one when they pay, and you can change anyone&apos;s in the Members list.
      </p>
      {on.length === 0 && <p className="text-sm text-amber-200">No memberships yet. Add your first one below.</p>}
      {on.map((t, i) => (
        <Row key={t.id} type={t} first={i === 0} last={i === on.length - 1} run={run} />
      ))}
      <Row run={run} clubId={clubId} />
      {off.length > 0 && (
        <div className="text-sm text-ocean-400">
          Turned off:{" "}
          {off.map((t, i) => (
            <span key={t.id}>
              {i > 0 && ", "}
              {t.name}{" "}
              <button type="button" onClick={() => run({ action: "toggle", id: t.id, active: true })} className="text-emerald-300 hover:underline">
                turn back on
              </button>
            </span>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-coral-400">{error}</p>}
    </div>
  );
}

function Row({
  type,
  clubId,
  first,
  last,
  run,
}: {
  type?: MembershipType;
  clubId?: string;
  first?: boolean;
  last?: boolean;
  run: (payload: Record<string, unknown>) => Promise<boolean>;
}) {
  const start = {
    name: type?.name ?? "",
    price: type ? String(type.price_cents / 100) : "",
    period: type?.period ?? "year",
    description: type?.description ?? "",
    household: type?.household ?? false,
    householdMax: String(type?.household_max ?? 5),
  };
  const [f, setF] = useState(start);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(f) !== JSON.stringify(start);

  async function save() {
    setBusy(true);
    const ok = await run({
      action: "save",
      ...(type ? { id: type.id } : { clubId }),
      name: f.name,
      description: f.description,
      priceCents: Math.round((Number(f.price.replace(/[$,\s]/g, "")) || 0) * 100),
      period: f.period,
      household: f.household,
      householdMax: Number(f.householdMax) || 5,
    });
    setBusy(false);
    if (ok && !type) setF({ name: "", price: "", period: "year", description: "", household: false, householdMax: "5" });
  }

  return (
    <div className={`grid gap-2 rounded-xl border p-3 sm:grid-cols-[1.2fr_0.7fr_0.9fr_auto] sm:items-center ${type ? "border-ocean-800/60" : "border-dashed border-ocean-700/60"}`}>
      <input className={INPUT} value={f.name} maxLength={40} placeholder={type ? "Name" : "New membership, like Youth"} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <div className="flex items-center gap-1 rounded-lg border border-ocean-700/60 bg-ocean-950/60 px-2.5">
        <span className="text-ocean-500">$</span>
        <input className="min-h-[40px] w-full bg-transparent text-sm text-white placeholder:text-ocean-500 focus:outline-none" inputMode="decimal" value={f.price} placeholder="30" onChange={(e) => setF({ ...f, price: e.target.value })} />
      </div>
      <select className={INPUT} value={f.period} onChange={(e) => setF({ ...f, period: e.target.value as "year" | "lifetime" })}>
        <option value="year">Every year</option>
        <option value="lifetime">One time (lifetime)</option>
      </select>
      <div className="flex items-center justify-end gap-1">
        {type && (
          <>
            <button type="button" disabled={first || busy} onClick={() => run({ action: "move", id: type.id, dir: "up" })} className="rounded-lg p-1.5 text-ocean-400 hover:bg-ocean-800 disabled:opacity-30" title="Move up">
              <ArrowUp className="h-4 w-4" />
            </button>
            <button type="button" disabled={last || busy} onClick={() => run({ action: "move", id: type.id, dir: "down" })} className="rounded-lg p-1.5 text-ocean-400 hover:bg-ocean-800 disabled:opacity-30" title="Move down">
              <ArrowDown className="h-4 w-4" />
            </button>
          </>
        )}
        {(changed || !type) && (
          <button
            type="button"
            onClick={save}
            disabled={busy || !f.name.trim() || f.price.trim() === ""}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-600 px-3 text-sm text-white hover:bg-emerald-500 disabled:opacity-40"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : !type ? <Plus className="h-4 w-4" /> : null} {type ? "Save" : "Add"}
          </button>
        )}
        {type && !changed && (
          <button type="button" onClick={() => run({ action: "toggle", id: type.id, active: false })} className="px-2 text-xs text-ocean-400 hover:text-coral-400">
            Turn off
          </button>
        )}
      </div>
      <input
        className={`${INPUT} sm:col-span-4`}
        value={f.description}
        maxLength={200}
        placeholder="Who it's for (optional), like Under 18, or two adults and kids at one address"
        onChange={(e) => setF({ ...f, description: e.target.value })}
      />
      <label className="flex flex-wrap items-center gap-2 text-sm text-ocean-300 sm:col-span-4">
        <input type="checkbox" className="accent-emerald-500" checked={f.household} onChange={(e) => setF({ ...f, household: e.target.checked })} />
        Covers a household (family plan): the person who pays can add people, up to
        <input
          className="min-h-[32px] w-14 rounded-lg border border-ocean-700/60 bg-ocean-950/60 px-2 text-white disabled:opacity-40"
          inputMode="numeric"
          disabled={!f.household}
          value={f.householdMax}
          onChange={(e) => setF({ ...f, householdMax: e.target.value })}
        />
        people in all
      </label>
    </div>
  );
}
