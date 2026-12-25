import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import FixActions from "../store-fixes/FixActions";
import { CARD, day } from "@/lib/crm/stages";
import { FIX_KIND, type FixRow } from "@/lib/admin/shopFacts";

/** The amber box at the top of a contact when something there waits on Chris. */
export function NeedsYou({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Needs you" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 shadow-sm">
      <h2 className="mb-3 font-semibold text-amber-950">Needs you</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** One wrong detail a shopper flagged: what they said, what the page says now, and what to do about it. */
export function FixCard({ fix, now, editHref }: { fix: FixRow; now: string | null; editHref: string | null }) {
  return (
    <div className={`${CARD} p-4`}>
      <p className="text-sm text-slate-600">
        <span className="font-medium text-slate-900">Fix: {FIX_KIND[fix.kind] ?? fix.kind}</span> · {fix.by ? `@${fix.by}` : "a member"} · {day(fix.created_at)}
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm">{fix.body}</p>
      {now && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">Their page says: {now}</p>}
      {fix.kind === "closed" ? (
        <p className="mt-2 text-sm text-slate-600">If they really closed, press Fixed, then take them off the directory under Listing.</p>
      ) : (
        editHref && (
          <p className="mt-2 text-sm">
            <Link href={editHref} target="_blank" className="text-sky-800 underline">Change it on their page</Link>
            <span className="text-slate-600">, then press Fixed.</span>
          </p>
        )
      )}
      <FixActions id={fix.id} />
    </div>
  );
}

export type Stat = { label: string; value: string; sub?: string; change?: { now: number; before: number } };

/** The main numbers in one strip, so they're there without opening the full stats. */
export function Numbers({ title, stats, more }: { title: string; stats: Stat[]; more?: { href: string; label: string } }) {
  return (
    <section className={`${CARD} mb-4`} aria-label="Numbers">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-3">
        <h2 className="font-semibold">{title}</h2>
        {more && <Link href={more.href} className="text-sm text-sky-800 hover:underline">{more.label}</Link>}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 pt-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col">
            <dt className="order-2 text-sm text-slate-600">{s.label}</dt>
            <dd className="order-1 flex items-baseline gap-2 text-2xl font-semibold tabular-nums">
              {s.value}
              {s.change && s.change.before > 0 && s.change.now !== s.change.before && (
                <span className={`inline-flex items-center text-sm font-medium ${s.change.now > s.change.before ? "text-emerald-700" : "text-rose-700"}`} title={`${s.change.before} the 30 days before`}>
                  {s.change.now > s.change.before ? <ArrowUpRight className="h-4 w-4" aria-label="Up" /> : <ArrowDownRight className="h-4 w-4" aria-label="Down" />}
                  {Math.abs(Math.round(((s.change.now - s.change.before) / s.change.before) * 100))}%
                </span>
              )}
            </dd>
            {s.sub && <dd className="order-3 text-sm text-slate-600">{s.sub}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
