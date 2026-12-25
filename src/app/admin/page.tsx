import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, ChevronRight, Mail } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DAY, allMembers, signupsByDay } from "@/lib/admin/members";
import { CARD, day, today } from "@/lib/crm/stages";
import DayBars from "@/components/stats/DayBars";
import { queueStatus, queueSamples } from "@/lib/admin/pending";
import { readHealth, verdict } from "@/lib/email/health";
import InboxActions from "./InboxActions";
import { requireAdmin } from "@/lib/admin/requireAdmin";

// Queues simple enough to decide right in the Inbox. Everything else opens its own screen.
const INLINE_QUEUES = new Set(["Events to approve", "Glossary terms"]);
// These get their own card with names on it.
const FOLLOW_UPS = new Set(["Shop follow-ups", "Club follow-ups"]);

export const metadata: Metadata = { title: "Admin · Home" };
export const dynamic = "force-dynamic";

/**
 * Home: what's waiting, who to follow up with, the main numbers and the AI team's
 * latest brief. Queues come from lib/admin/sections.ts.
 */
function age(hours: number | null): string {
  if (hours === null) return "";
  if (hours < 1) return "under an hour";
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"}`;
  return `${Math.round(hours / 24)} days`;
}

/** The opening of a markdown report as plain sentences, enough to know whether to open it. Bare headings are left out. */
function briefOpening(md: string): string[] {
  return md
    .split("\n")
    .map((l) => l.replace(/^\s*(#{1,6}|[-*+]|\d+\.)\s+/, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").trim())
    .filter((l) => l && !l.startsWith("|") && !/^-{3,}$/.test(l) && (l.split(/\s+/).length > 3 || /[.!?\d]/.test(l)))
    .slice(0, 5);
}

type FollowUp = { id: string; name: string; follow_up_on: string; follow_up_note: string | null };
async function followUps(kind: "shop" | "club") {
  const { data } = await supabaseAdmin
    .from(kind === "shop" ? "crm_shops" : "crm_clubs")
    .select("id, name, follow_up_on, follow_up_note")
    .lte("follow_up_on", today())
    .order("follow_up_on", { ascending: true })
    .limit(8);
  return ((data ?? []) as FollowUp[]).map((f) => ({ ...f, kind }));
}

export default async function AdminHomePage() {
  await requireAdmin();
  const weekAgo = new Date(Date.now() - 7 * DAY).toISOString();
  const head = { count: "exact" as const, head: true };
  const [queues, health, members, shopsJoined, shopsAll, adsNew, adsLive, dueShops, dueClubs, brief] = await Promise.all([
    queueStatus(true),
    readHealth(),
    allMembers(),
    supabaseAdmin.from("crm_shops").select("id", head).eq("claimed", true),
    supabaseAdmin.from("crm_shops").select("id", head),
    supabaseAdmin.from("listings").select("id", head).gte("created_at", weekAgo),
    supabaseAdmin.from("listings").select("id", head).eq("status", "active"),
    followUps("shop"),
    followUps("club"),
    supabaseAdmin
      .from("ops_runs")
      .select("report, started_at")
      .in("worker_key", ["morning", "weekly"])
      .eq("status", "done")
      .not("report", "is", null)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const waiting = queues
    .filter((q) => q.count > 0 && !FOLLOW_UPS.has(q.label))
    .sort((a, b) => (b.oldestHours ?? 0) - (a.oldestHours ?? 0));
  const total = waiting.reduce((sum, q) => sum + q.count, 0);
  const samples = await Promise.all(waiting.map((q) => queueSamples(q.label)));
  const due = [...dueShops, ...dueClubs].sort((a, b) => a.follow_up_on.localeCompare(b.follow_up_on)).slice(0, 8);
  const dueTotal = queues.filter((q) => FOLLOW_UPS.has(q.label)).reduce((n, q) => n + q.count, 0);

  const joined = (days: number) => members.filter((m) => Date.now() - new Date(m.created_at).getTime() < days * DAY).length;
  const week = joined(7);
  const lastWeek = joined(14) - week;
  const n = (r: { count: number | null }) => (r.count ?? 0).toLocaleString("en-US");
  const tiles = [
    { label: "New members this week", value: week.toLocaleString("en-US"), sub: `${lastWeek} the week before`, href: "/admin/site-stats" },
    { label: "All members", value: members.length.toLocaleString("en-US"), sub: `${joined(30)} joined in 30 days`, href: "/admin/site-stats" },
    { label: "Shops joined", value: n(shopsJoined), sub: `of ${n(shopsAll)} listed`, href: "/admin/crm?stage=joined" },
    { label: "New ads this week", value: n(adsNew), sub: `${n(adsLive)} live now`, href: "/marketplace" },
  ];

  const v = health.ok ? verdict(health.health) : null;
  const emailLine = health.ok ? v!.line : `The email health check couldn't run: ${health.error}`;
  const tone = health.ok ? v!.tone : "bad";
  const dot = tone === "bad" ? "bg-rose-600" : tone === "warn" ? "bg-amber-500" : tone === "idle" ? "bg-slate-400" : "bg-emerald-600";
  const report = (brief.data?.report as string | undefined) ?? "";

  return (
    <main>
      <div>
        <h1 className="text-2xl font-semibold">Home</h1>
        <p className="mb-5 text-slate-600">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/Los_Angeles" })}
        </p>

        <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {tiles.map((t) => (
            <Link key={t.label} href={t.href} className={`${CARD} p-4 hover:border-slate-400`}>
              <span className="block text-sm text-slate-600">{t.label}</span>
              <span className="block text-3xl font-semibold tabular-nums">{t.value}</span>
              <span className="block text-sm text-slate-600">{t.sub}</span>
            </Link>
          ))}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="space-y-5">
          <section className={CARD}>
            <h2 className="border-b border-slate-200 px-4 py-3 font-semibold">
              Waiting on you{total > 0 && <span className="font-normal text-slate-600"> · {total}, oldest first</span>}
            </h2>
            {waiting.length === 0 ? (
              <p className="flex items-center gap-2.5 px-4 py-8 text-slate-700">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" /> You&apos;re caught up. Nothing is waiting.
              </p>
            ) : (
              <ul className="divide-y divide-slate-200">
                {waiting.map((q, i) => (
                  <li key={`${q.href}-${q.label}`} className="px-4 py-3">
                    <Link href={q.href} className="group flex items-center gap-3">
                      <span className="grid h-7 min-w-[1.75rem] place-items-center rounded-md bg-amber-100 px-1.5 text-sm font-semibold tabular-nums text-amber-900">{q.count}</span>
                      <span className="min-w-0 flex-1 font-medium text-sky-800 group-hover:underline">{q.label}</span>
                      {q.oldestHours !== null && <span className="shrink-0 text-sm text-slate-600">oldest {age(q.oldestHours)}</span>}
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                    </Link>
                    {samples[i].length > 0 && (
                      <ul className="mt-1.5 space-y-1 pl-10 text-sm">
                        {samples[i].map((it, j) => (
                          <li key={j} className="flex items-center gap-3">
                            {it.href ? (
                              <Link href={it.href} className="min-w-0 flex-1 truncate text-sky-800 hover:underline">{it.title}</Link>
                            ) : (
                              <span className="min-w-0 flex-1 truncate text-slate-700">{it.title}</span>
                            )}
                            {it.id && INLINE_QUEUES.has(q.label) && <InboxActions queue={q.label} id={it.id} extra={it.extra} />}
                          </li>
                        ))}
                        {q.count > samples[i].length && <li className="text-slate-600">and {q.count - samples[i].length} more</li>}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
            <section className={`${CARD} p-4`}>
              <h2 className="mb-2 font-semibold">Sign-ups, last 30 days</h2>
              <DayBars points={signupsByDay(members)} unit="sign-ups" height={160} />
            </section>
          </div>

          <div className="space-y-5">
            <section className={CARD}>
              <h2 className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 font-semibold">
                <CalendarClock className="h-4 w-4 text-slate-500" /> Follow-ups due
              </h2>
              {due.length === 0 ? (
                <p className="px-4 py-4 text-sm text-slate-600">Nobody to follow up with today. Set a date on any shop or club and it shows up here.</p>
              ) : (
                <ul className="divide-y divide-slate-200 text-sm">
                  {due.map((f) => (
                    <li key={f.id} className="px-4 py-2.5">
                      <Link href={`/admin/crm/${f.kind}s/${f.id}`} className="font-medium text-sky-800 hover:underline">{f.name}</Link>
                      <span className={f.follow_up_on < today() ? "text-rose-700" : "text-slate-600"}> · {f.follow_up_on < today() ? day(f.follow_up_on) : "Today"}</span>
                      {f.follow_up_note && <span className="block text-slate-700">{f.follow_up_note}</span>}
                    </li>
                  ))}
                  {dueTotal > due.length && <li className="px-4 py-2.5 text-slate-600">and {dueTotal - due.length} more</li>}
                </ul>
              )}
            </section>

            {/* Email gets its own line, because silence from an email system looks just like it working. */}
            <Link href="/admin/email" className={`${CARD} flex items-start gap-3 p-4 text-sm hover:border-slate-400`}>
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              <span className="min-w-0 flex-1"><span className={`mr-2 inline-block h-2 w-2 rounded-full ${dot}`} />{emailLine}</span>
            </Link>

            {report && (
              <section className={`${CARD} p-4`}>
                <h2 className="font-semibold">AI team brief</h2>
                <p className="mb-2 text-sm text-slate-600">{day(brief.data?.started_at as string)}</p>
                <div className="space-y-1.5 text-sm text-slate-700">{briefOpening(report).map((l, i) => <p key={i}>{l}</p>)}</div>
                <Link href="/admin/ops" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-sky-800 hover:underline">
                  Read it all <ArrowRight className="h-4 w-4" />
                </Link>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
