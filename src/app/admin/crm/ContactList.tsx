import Link from "next/link";
import { BellRing, CalendarClock, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { needsYou } from "@/lib/admin/shopFacts";
import { formatPhone } from "@/lib/phone";
import { STATE_NAMES } from "@/lib/stores/places";
import { BTN2, CARD, FIELD, STAGES, day, stageOf, today, type Kind } from "@/lib/crm/stages";

export type ListParams = { q?: string; stage?: string; state?: string; due?: string; needs?: string; page?: string };
const PER_PAGE = 50;

type Row = {
  id: string; name: string; city: string | null; state: string | null; email: string | null; phone: string | null;
  stage: string; contact_name: string | null; last_contact_at: string | null; follow_up_on: string | null; follow_up_note: string | null;
  auto_on?: boolean; auto_sent?: number; members?: number; meetings?: number; website: string | null;
};

/** One list for both tabs. The columns and steps differ; the way it works doesn't. */
export default async function ContactList({ kind, params }: { kind: Kind; params: ListParams }) {
  const table = kind === "shop" ? "crm_shops" : "crm_clubs";
  const base = kind === "shop" ? "/admin/crm" : "/admin/crm/clubs";
  const stages = STAGES[kind];
  const q = String(params.q ?? "").trim();
  const stage = stages.some((s) => s.key === params.stage) ? (params.stage as string) : "";
  const state = /^[A-Z]{2}$/.test(params.state ?? "") ? (params.state as string) : "";
  const needs = params.needs === "1";
  const due = !needs && params.due === "1";
  const page = Math.max(1, Number(params.page) || 1);
  const safe = q.replace(/[^\p{L}\p{N} .'&@-]/gu, " ").trim();

  const [waiting, { count: suggested }] = await Promise.all([
    needsYou(kind),
    kind === "shop"
      ? supabaseAdmin.from("fish_stores").select("id", { count: "exact", head: true }).eq("status", "pending")
      : Promise.resolve({ count: 0 }),
  ]);
  const NONE = "00000000-0000-0000-0000-000000000000";

  // Everything but the stage, so the step counts match the search.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const narrow = (query: any) => {
    if (safe) query = query.or(["name", "city", "email", "contact_name"].map((c) => `${c}.ilike."%${safe}%"`).join(","));
    if (state) query = query.eq("state", state);
    if (due) query = query.lte("follow_up_on", today());
    if (needs) query = query.in("id", waiting.size ? [...waiting.keys()] : [NONE]);
    return query;
  };
  let list = narrow(supabaseAdmin.from(table).select("*", { count: "exact" }));
  if (stage) list = list.eq("stage", stage);
  list = due
    ? list.order("follow_up_on", { ascending: true })
    : list.order("name", { ascending: true });
  const [{ data, count, error }, ...counts] = await Promise.all([
    list.range((page - 1) * PER_PAGE, page * PER_PAGE - 1),
    ...stages.map((s) => narrow(supabaseAdmin.from(table).select("id", { count: "exact", head: true })).eq("stage", s.key)),
  ]);

  if (error && error.code !== "PGRST103") {
    return (
      <p className={`${CARD} p-6 text-slate-700`}>
        The CRM needs its database update first. Run 0129_crm.sql in Supabase, then reload this page.
      </p>
    );
  }
  const rows = (data ?? []) as Row[];
  const total = (count as number | null) ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const href = (patch: Partial<ListParams>) => {
    const p = new URLSearchParams();
    const next: ListParams = { q, stage, state, due: due ? "1" : "", needs: needs ? "1" : "", ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, String(v));
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const step = (s: (typeof stages)[number], i: number) => {
    const on = stage === s.key;
    return (
      <Link
        key={s.key}
        href={href({ stage: on ? "" : s.key, page: "" })}
        aria-pressed={on}
        title={s.hint}
        className={`min-w-[8.5rem] flex-1 md:min-w-0 rounded-lg border px-3 py-2.5 ${
          on ? "border-sky-700 bg-sky-50 ring-1 ring-sky-700" : "border-slate-200 bg-white hover:border-slate-400"
        }`}
      >
        <span className="block text-xl font-semibold tabular-nums">{((counts[i] as { count: number | null })?.count ?? 0).toLocaleString("en-US")}</span>
        <span className="block text-sm leading-tight text-slate-700">{s.label}</span>
      </Link>
    );
  };
  const now = today();

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{kind === "shop" ? "Shops" : "Clubs"}</h1>
          <p className="text-sm text-slate-600">
            {kind === "shop"
              ? "Invite the owner, they claim the page, you approve it."
              : "Check the club is active, write to it, then help it set up its page."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
        <Link href={href({ needs: needs ? "" : "1", due: "", stage: "", page: "" })} aria-pressed={needs} className={`${BTN2} ${needs ? "!border-sky-700 !bg-sky-50 !text-sky-800" : ""}`}>
          <BellRing className="h-4 w-4" /> Needs you
          {waiting.size > 0 && <span className="rounded-full bg-amber-200 px-1.5 text-xs font-semibold text-amber-900">{waiting.size}</span>}
        </Link>
        <Link href={href({ due: due ? "" : "1", needs: "", stage: "", page: "" })} aria-pressed={due} className={`${BTN2} ${due ? "!border-sky-700 !bg-sky-50 !text-sky-800" : ""}`}>
          <CalendarClock className="h-4 w-4" /> {due ? "Showing follow-ups due" : "Follow-ups due"}
        </Link>
        </div>
      </div>

      {!!suggested && (
        <Link href="/admin/pending-shops" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 hover:border-amber-500">
          <span><strong className="font-semibold">{suggested} new {suggested === 1 ? "shop" : "shops"}</strong> suggested by members. Check {suggested === 1 ? "it" : "them"} before {suggested === 1 ? "it goes" : "they go"} in the directory.</span>
          <ChevronRight className="h-4 w-4 shrink-0" />
        </Link>
      )}

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0.5 sm:pt-0.5">{stages.map((s, i) => step(s, i))}</div>

      <form action={base} className="mb-4 flex flex-col gap-2 sm:flex-row">
        {stage && <input type="hidden" name="stage" value={stage} />}
        {needs && <input type="hidden" name="needs" value="1" />}
        {due && <input type="hidden" name="due" value="1" />}
        <label className="relative flex-1">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input name="q" defaultValue={q} placeholder="Name, city, contact or email" className={`${FIELD} !pl-9`} />
        </label>
        <select name="state" defaultValue={state} aria-label="State" className={`${FIELD} sm:!w-48`}>
          <option value="">All states</option>
          {Object.entries(STATE_NAMES).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </select>
        <button className={BTN2}>Search</button>
        {(q || state || stage || due || needs) && <Link href={base} className="self-center px-2 text-sm text-sky-800 underline">Clear</Link>}
      </form>

      <div className={`${CARD} overflow-hidden`}>
        {rows.length === 0 ? (
          <p className="px-4 py-12 text-center text-slate-600">{needs && !q && !state && !stage ? "Nothing here needs you." : due ? "Nothing to follow up on today." : "Nothing matches that."}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="hidden border-b border-slate-200 bg-slate-50 text-slate-600 md:table-header-group">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Step</th>
                <th className="px-4 py-2.5 font-medium">Contact</th>
                <th className="px-4 py-2.5 font-medium">{kind === "shop" ? "Last contact" : "Page"}</th>
                <th className="whitespace-nowrap px-4 py-2.5 font-medium">Follow up</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((r) => {
                const s = stageOf(kind, r.stage);
                const w = waiting.get(r.id);
                const late = r.follow_up_on && r.follow_up_on <= now;
                return (
                  <tr key={r.id} className="relative block px-4 py-3 hover:bg-sky-50/60 md:table-row md:p-0">
                    <td className="block md:table-cell md:px-4 md:py-3">
                      <Link href={`/admin/crm/${kind}s/${r.id}`} className="font-medium text-sky-800 after:absolute after:inset-0 hover:underline">
                        {r.name}
                      </Link>
                      <span className="block text-slate-600">{[r.city, r.state].filter(Boolean).join(", ") || "No location"}</span>
                    </td>
                    <td className="inline-block pt-2 md:table-cell md:px-4 md:py-3">
                      <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ring-1 ${s.tone}`}>{s.label}</span>
                      {w && (w.fixes > 0 || (w.claims > 0 && r.stage !== "claim_waiting")) && (
                        <span className="ml-1.5 inline-block whitespace-nowrap rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 ring-1 ring-amber-200">
                          {w.claims > 0 && r.stage !== "claim_waiting" ? "Claim to check" : `${w.fixes} ${w.fixes === 1 ? "fix" : "fixes"}`}
                        </span>
                      )}
                    </td>
                    <td className="block break-words pt-1 text-slate-700 md:table-cell md:max-w-[15rem] md:px-4 md:py-3">
                      {r.contact_name && <span className="block">{r.contact_name}</span>}
                      <span className="block truncate text-slate-600">{r.email || (r.phone && formatPhone(r.phone)) || r.website || "No contact info"}</span>
                    </td>
                    <td className="hidden text-slate-700 md:table-cell md:px-4 md:py-3">
                      {kind === "shop" ? (
                        <>
                          {day(r.last_contact_at) || "Never"}
                          {r.auto_on && <span className="block text-xs text-slate-500">Automatic emails on</span>}
                        </>
                      ) : r.stage === "setting_up" || r.stage === "running" ? (
                        `${r.members} ${r.members === 1 ? "member" : "members"}, ${r.meetings} ${r.meetings === 1 ? "meeting" : "meetings"}`
                      ) : (
                        "Not claimed"
                      )}
                    </td>
                    <td className={`block pt-1 md:table-cell md:px-4 md:py-3 ${late ? "font-medium text-rose-700" : "text-slate-700"}`}>
                      {r.follow_up_on && (
                        <>
                          {day(r.follow_up_on)}
                          {r.follow_up_note && <span className="block max-w-[14rem] truncate text-xs font-normal text-slate-600">{r.follow_up_note}</span>}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {needs && (
        <p className="mt-3 text-sm text-slate-600">
          {!stage && !q && !state && waiting.size > total && `${waiting.size - total} more ${waiting.size - total === 1 ? "is" : "are"} for ${kind}s that aren't on this list. `}
          {kind === "shop" ? (
            <>See <Link href="/admin/stores" className="text-sky-800 underline">all claims</Link> or <Link href="/admin/store-fixes" className="text-sky-800 underline">all fixes</Link> on one page.</>
          ) : (
            <>See <Link href="/admin/clubs" className="text-sky-800 underline">all club claims</Link> on one page.</>
          )}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
        <span>
          {total.toLocaleString("en-US")} {kind}{total === 1 ? "" : "s"}
          {kind === "shop" && <> · <Link href="/admin/shops?view=archive" className="text-sky-800 underline">Shops taken off the directory</Link></>}
        </span>
        {pages > 1 && (
          <span className="flex items-center gap-2">
            {page > 1 && <Link href={href({ page: String(page - 1) })} className={BTN2} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Link>}
            Page {page} of {pages}
            {page < pages && <Link href={href({ page: String(page + 1) })} className={BTN2} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Link>}
          </span>
        )}
      </div>
    </div>
  );
}
