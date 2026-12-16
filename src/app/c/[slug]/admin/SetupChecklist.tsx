import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";

/** First steps for a new club, so nobody is left wondering what to do next. Hides itself once done. */
export type SetupStep = { key: string; label: string; hint: string; href: string; done: boolean };

export default function SetupChecklist({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <section className="mb-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.05] p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg text-white">Get your club set up</h2>
        <span className="shrink-0 text-sm text-ocean-300">
          {done} of {steps.length} done
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ocean-800">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.round((done / steps.length) * 100)}%` }} />
      </div>
      <ul className="mt-4 space-y-1">
        {steps.map((s) => (
          <li key={s.key}>
            <Link
              href={s.href}
              className={`flex min-h-[48px] items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-ocean-800/40 ${s.done ? "opacity-60" : ""}`}
            >
              {s.done ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <Circle className="mt-0.5 h-5 w-5 shrink-0 text-ocean-500" />
              )}
              <span>
                <span className={`block ${s.done ? "text-ocean-300 line-through" : "text-white"}`}>{s.label}</span>
                {!s.done && <span className="block text-sm text-ocean-400">{s.hint}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
