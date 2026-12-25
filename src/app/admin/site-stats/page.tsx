import type { Metadata } from "next";
import Link from "next/link";
import { Search, UserPlus, Users, MailCheck, MailWarning } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DAY, allMembers, pacificDay, signupsByDay } from "@/lib/admin/members";
import { BTN2, FIELD } from "@/lib/crm/stages";
import DayBars from "@/components/stats/DayBars";
import Avatar from "@/components/profile/Avatar";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Members" };
export const dynamic = "force-dynamic";

function ago(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  if (d < 14) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function Tile({ label, value, sub, Icon }: { label: string; value: string; sub?: string; Icon: typeof Users }) {
  return (
    <div className="rounded-2xl border border-ocean-800/60 bg-ocean-950/40 p-4">
      <p className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-ocean-400">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="mt-1 font-display text-3xl text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ocean-500">{sub}</p>}
    </div>
  );
}

/**
 * The whole site at a glance, starting with the people: who's joining,
 * how fast, and who the newest members are.
 */
export default async function SiteStatsPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  await requireAdmin();
  const params = await searchParams;
  const q = String(params.q ?? "").trim().slice(0, 80);
  const show = Math.min(500, Math.max(25, Number(params.show) || 25));
  const members = await allMembers();
  const now = Date.now();
  const today = pacificDay(new Date());

  const within = (days: number) => members.filter((m) => now - new Date(m.created_at).getTime() < days * DAY).length;
  const joinedToday = members.filter((m) => pacificDay(m.created_at) === today).length;
  const week = within(7);
  const prevWeek = within(14) - week;
  const month = within(30);
  const unconfirmed = members.filter((m) => !m.confirmed && now - new Date(m.created_at).getTime() < 30 * DAY).length;
  const active7 = members.filter((m) => m.last_sign_in_at && now - new Date(m.last_sign_in_at).getTime() < 7 * DAY).length;

  const points = signupsByDay(members);

  // The newest members, or everyone whose name, username or email matches the search.
  const byNewest = [...members].sort((a, b) => b.created_at.localeCompare(a.created_at));
  let found = byNewest;
  if (q) {
    const safe = q.replace(/^@/, "").replace(/[^\p{L}\p{N} .'_-]/gu, " ").trim();
    const { data: named } = safe
      ? await supabaseAdmin.from("profiles").select("id").or(`username.ilike."%${safe}%",full_name.ilike."%${safe}%"`).limit(500)
      : { data: [] };
    const ids = new Set((named ?? []).map((n) => n.id as string));
    found = byNewest.filter((m) => ids.has(m.id) || m.email?.toLowerCase().includes(q.toLowerCase()));
  }
  const newest = found.slice(0, show);
  const { data: profs } = newest.length
    ? await supabaseAdmin.from("profiles").select("id, username, full_name, avatar_url, suspended_at").in("id", newest.map((m) => m.id))
    : { data: [] };
  const byId = new Map(((profs ?? []) as { id: string; username: string | null; full_name: string | null; avatar_url: string | null; suspended_at: string | null }[]).map((p) => [p.id, p]));

  const trend =
    prevWeek > 0
      ? `${week >= prevWeek ? "▲" : "▼"} ${Math.abs(Math.round(((week - prevWeek) / prevWeek) * 100))}% vs the week before`
      : week > 0
        ? "up from none the week before"
        : "none the week before either";

  return (
    <main>
      <div>
        <h1>Members</h1>
        <p className="mb-6 text-sm text-ocean-400">Everyone with an account. Days are Pacific time.</p>

        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Today" value={joinedToday.toLocaleString()} sub="new sign-ups" Icon={UserPlus} />
          <Tile label="Last 7 days" value={week.toLocaleString()} sub={trend} Icon={UserPlus} />
          <Tile label="Last 30 days" value={month.toLocaleString()} sub={`${unconfirmed} haven't confirmed their email`} Icon={UserPlus} />
          <Tile label="All members" value={members.length.toLocaleString()} sub={`${active7.toLocaleString()} signed in this week`} Icon={Users} />
        </div>

        <form action="/admin/site-stats" className="mb-6 flex gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Find a member</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input name="q" defaultValue={q} placeholder="Find a member by name, username or email" className={`${FIELD} !pl-9`} />
          </label>
          <button className={BTN2}>Search</button>
          {q && <Link href="/admin/site-stats" className="self-center px-2 text-sm text-sky-800 underline">Clear</Link>}
        </form>

        {!q && (
        <section className="mb-8 rounded-2xl border border-ocean-800/60 bg-ocean-950/40 p-4">
          <h2 className="mb-3 text-sm font-medium text-white">New sign-ups, last 30 days</h2>
          <DayBars points={points} unit="sign-ups" />
        </section>
        )}

        <section>
          <h2 className="mb-3 text-sm font-medium text-white">{q ? `${found.length} ${found.length === 1 ? "member matches" : "members match"} "${q}"` : "Newest members"}</h2>
          {newest.length === 0 ? (
            <p className="text-sm text-ocean-400">{q ? "Nobody matches that. Try part of their name or email." : "No members yet."}</p>
          ) : (
            <ul className="divide-y divide-ocean-800/60 overflow-hidden rounded-2xl border border-ocean-800/60 bg-ocean-950/40">
              {newest.map((m) => {
                const p = byId.get(m.id);
                const name = p?.full_name || (p?.username ? `@${p.username}` : "No profile yet");
                return (
                  <li key={m.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {p?.username ? (
                        <Link href={`/u/${p.username}`} aria-label={name} className="shrink-0">
                          <Avatar name={p.full_name || p.username} src={p.avatar_url} size={40} />
                        </Link>
                      ) : (
                        <Avatar name={p?.full_name || m.email || "?"} src={p?.avatar_url} size={40} />
                      )}
                      <div className="min-w-0 flex-1">
                      <p className="truncate text-white">
                        {p?.username ? (
                          <Link href={`/u/${p.username}`} className="underline decoration-ocean-600 hover:decoration-white">
                            {name}
                          </Link>
                        ) : (
                          name
                        )}
                        {p?.username && p.full_name && <span className="ml-2 text-xs text-ocean-500">@{p.username}</span>}
                      </p>
                      {m.email && (
                        <a href={`mailto:${m.email}`} className="block truncate text-xs text-ocean-400 hover:text-white">
                          {m.email}
                        </a>
                      )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 pl-[52px] text-xs sm:pl-0">
                      <span
                        className={`inline-flex items-center gap-1 ${m.confirmed ? "text-emerald-300" : "text-amber-300"}`}
                        title={m.confirmed ? "Email confirmed" : "Hasn't clicked the confirmation email yet"}
                      >
                        {m.confirmed ? <MailCheck className="h-3.5 w-3.5" /> : <MailWarning className="h-3.5 w-3.5" />}
                        {m.confirmed ? "Confirmed" : "Not confirmed"}
                      </span>
                      <span className="text-ocean-400">Joined {ago(m.created_at)}</span>
                      {p?.suspended_at && <Link href="/admin/reports#suspended" className="font-medium text-rose-700 underline">Suspended</Link>}
                      {p?.username && <Link href={`/admin/bubbles?to=${encodeURIComponent(p.username)}`} className="text-sky-800 hover:underline">Give bubbles</Link>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {found.length > show && (
            <Link href={`/admin/site-stats?${new URLSearchParams({ ...(q ? { q } : {}), show: String(show + 75) })}`} scroll={false} className={`${BTN2} mt-4`}>
              Show more
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
