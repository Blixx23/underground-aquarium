"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, RotateCcw } from "lucide-react";

/**
 * First steps for a new club, one at a time so it doesn't feel like homework.
 * Skipped steps are remembered on this device; done steps come from the club's data.
 * Hides itself once everything is done or skipped.
 */
export type SetupStep = { key: string; label: string; hint: string; href: string; done: boolean };

export default function SetupChecklist({ steps, clubId }: { steps: SetupStep[]; clubId: string }) {
  const storeKey = `ua_club_setup_skipped_${clubId}`;
  const [skipped, setSkipped] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storeKey);
      if (raw) setSkipped(JSON.parse(raw) as string[]);
    } catch {
      /* private mode: skips just won't stick */
    }
    setReady(true);
  }, [storeKey]);

  function save(next: string[]) {
    setSkipped(next);
    try {
      window.localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  const done = steps.filter((s) => s.done).length;
  if (done === steps.length || !ready) return null;

  const current = steps.find((s) => !s.done && !skipped.includes(s.key));
  const skippedOpen = steps.filter((s) => !s.done && skipped.includes(s.key));

  // Everything left was skipped: one quiet line to bring them back.
  if (!current) {
    return (
      <p className="mb-6 flex items-center gap-2 text-sm text-ocean-400">
        Setup: {skippedOpen.length} {skippedOpen.length === 1 ? "step" : "steps"} skipped.
        <button type="button" onClick={() => save([])} className="inline-flex items-center gap-1 text-emerald-300 hover:underline">
          <RotateCcw className="h-3.5 w-3.5" /> Show them
        </button>
      </p>
    );
  }

  const number = steps.indexOf(current) + 1;

  return (
    <section className="mb-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.05] p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-emerald-300">
          Set up your club · Step {number} of {steps.length}
        </p>
        {/* One dot per step: filled when done, dim when skipped. */}
        <div className="flex items-center gap-1" aria-hidden>
          {steps.map((s) => (
            <span
              key={s.key}
              className={`h-1.5 w-1.5 rounded-full ${
                s.done ? "bg-emerald-400" : s === current ? "bg-white" : skipped.includes(s.key) ? "bg-ocean-700" : "bg-ocean-500"
              }`}
            />
          ))}
        </div>
      </div>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-white">{current.label}</p>
          <p className="text-sm text-ocean-400">{current.hint}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => save([...skipped, current.key])}
            className="min-h-[40px] rounded-xl px-3 text-sm text-ocean-300 hover:bg-ocean-800/60 hover:text-white"
          >
            Skip
          </button>
          <Link
            href={current.href}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
          >
            Do it <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
      {done > 0 && (
        <p className="mt-2 flex items-center gap-1 text-xs text-ocean-500">
          <Check className="h-3.5 w-3.5 text-emerald-400" /> {done} done
          {skippedOpen.length > 0 && <> · {skippedOpen.length} skipped</>}
        </p>
      )}
    </section>
  );
}
