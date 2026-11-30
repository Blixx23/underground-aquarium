import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, ArrowRight, Mail, CheckCircle2 } from "lucide-react";
import { ADMIN_SECTIONS } from "@/lib/admin/sections";
import { queueStatus, queueSamples } from "@/lib/admin/pending";
import InboxActions from "./InboxActions";

// Queues simple enough to decide right in the Inbox. Everything else opens its own screen.
const INLINE_QUEUES = new Set(["Events to approve", "Glossary terms"]);
import { readHealth, verdict } from "@/lib/email/health";

export const metadata: Metadata = { title: "Admin inbox" };
export const dynamic = "force-dynamic";

/**
 * The admin dashboard shows only what's waiting. Every page is in the menu,
 * so there's no point listing them twice. Queues come from
 * lib/admin/sections.ts.
 */
function age(hours: number | null): string {
  if (hours === null) return "";
  if (hours < 1) return "under an hour";
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"}`;
  return `${Math.round(hours / 24)} days`;
}

export default async function AdminHubPage() {
  const [queues, health] = await Promise.all([queueStatus(true), readHealth()]);

  const waiting = queues.filter((q) => q.count > 0).sort((a, b) => (b.oldestHours ?? 0) - (a.oldestHours ?? 0));
  const total = waiting.reduce((sum, q) => sum + q.count, 0);
  const samples = await Promise.all(waiting.map((q) => queueSamples(q.label)));
  const iconFor = (section: string) => ADMIN_SECTIONS.find((s) => s.href === section)?.Icon ?? ShieldCheck;

  const v = health.ok ? verdict(health.health) : null;
  const emailLine = health.ok ? v!.line : `The email health check couldn't run: ${health.error}`;
  const emailTone = health.ok ? v!.tone : "bad";
  const emailClass =
    emailTone === "bad"
      ? "border-red-500/30 bg-red-500/10 text-red-100"
      : emailTone === "warn"
        ? "border-amber-500/30 bg-amber-500/10 text-amber-100"
        : emailTone === "idle"
          ? "border-ocean-700/60 bg-ocean-800/40 text-ocean-200"
          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-100";

  return (
    <main className="min-h-screen px-4 pb-20 pt-28 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="mb-2 flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-amber-300" />
          <h1 className="font-display text-2xl text-white sm:text-3xl">Inbox</h1>
        </div>
        <p className="mb-6 text-ocean-400">
          {total > 0 ? `${total} thing${total === 1 ? "" : "s"} waiting on you, oldest first.` : "Everything's caught up."}
        </p>

        {/* Email gets its own line at the top, because silence from an email
            system is indistinguishable from it working. */}
        <Link
          href="/admin/email"
          className={`mb-6 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm transition-colors hover:brightness-110 ${emailClass}`}
        >
          <Mail className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{emailLine}</span>
          <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 opacity-60" />
        </Link>

        {waiting.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-5 text-emerald-100">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            Nothing is waiting. Every queue is empty.
          </div>
        ) : (
          <ul className="space-y-2">
            {waiting.map((q, i) => {
              const Icon = iconFor(q.section);
              const items = samples[i];
              return (
                <li key={`${q.href}-${q.label}`} className="overflow-hidden rounded-2xl border border-ocean-800/60 bg-ocean-900/40">
                  <Link href={q.href} className="group flex items-center gap-3 p-4 transition-colors hover:bg-ocean-800/50">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-400 text-ocean-950">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-white">{q.label}</span>
                      <span className="block text-sm text-ocean-400">
                        {q.count} waiting{q.oldestHours !== null ? `, oldest ${age(q.oldestHours)}` : ""}
                      </span>
                    </span>
                    <span className="hidden text-sm text-amber-300 sm:inline">Review</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ocean-600 transition-transform group-hover:translate-x-1" />
                  </Link>
                  {items.length > 0 && (
                    <ul className="border-t border-ocean-800/60">
                      {items.map((it, j) => (
                        <li key={j} className="flex items-center gap-3 border-b border-ocean-800/40 px-4 py-2 text-sm last:border-0">
                          <Link href={q.href} className="min-w-0 flex-1 truncate text-ocean-200 hover:text-white">
                            {it.title}
                          </Link>
                          {it.at && (
                            <span className="shrink-0 text-xs text-ocean-500">
                              {age(Math.max(0, Math.round((Date.now() - new Date(it.at).getTime()) / 3_600_000)))}
                            </span>
                          )}
                          {it.id && INLINE_QUEUES.has(q.label) && <InboxActions queue={q.label} id={it.id} extra={it.extra} />}
                        </li>
                      ))}
                      {q.count > items.length && (
                        <li className="px-4 py-2 text-xs text-ocean-500">and {q.count - items.length} more</li>
                      )}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
