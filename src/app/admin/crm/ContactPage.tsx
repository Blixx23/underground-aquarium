import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Circle, ExternalLink } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { suppressionReasons } from "@/lib/email/suppress";
import { SITE } from "@/lib/email/queue";
import { claimToken } from "@/lib/stores/claimToken";
import { CLUB_DIRECTORY_PUBLIC } from "@/lib/clubs/flags";
import { CARD, STAGES, day, stageOf, type Kind } from "@/lib/crm/stages";
import { templatesFor } from "@/lib/crm/templates";
import Workspace, { type Item } from "./Workspace";
import { DetailsForm, FollowUp, StageButtons } from "./SideForms";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const web = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

export default async function ContactPage({ kind, id }: { kind: Kind; id: string }) {
  if (!UUID.test(id)) notFound();
  const shop = kind === "shop";
  const { data: c } = await supabaseAdmin.from(shop ? "crm_shops" : "crm_clubs").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  const email = (c.email as string | null) ?? null;

  const [{ data: log }, { data: auto }, reasons] = await Promise.all([
    supabaseAdmin.from("crm_log").select("id, type, subject, body, to_email, created_at").eq(shop ? "store_id" : "known_club_id", id).order("created_at", { ascending: false }).limit(200),
    // The automatic sequence, so one timeline shows everything they've had from us.
    shop && email
      ? supabaseAdmin.from("email_queue").select("id, kind, subject, status, sent_at, created_at").eq("to_email", email.toLowerCase()).eq("bulk", true).like("kind", "campaign:%").order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
    email ? suppressionReasons([email]) : Promise.resolve(new Map<string, string>()),
  ]);
  const items: Item[] = [
    ...(log ?? []).map((l) => ({ id: l.id as string, type: l.type as Item["type"], subject: l.subject as string | null, body: l.body as string, to: l.to_email as string | null, at: l.created_at as string })),
    ...(auto ?? []).map((m) => ({
      id: m.id as string, type: "auto" as const, subject: m.subject as string, body: m.status === "sent" ? "Automatic email, sent" : m.status === "pending" ? "Automatic email, waiting to go out" : "Automatic email, not delivered",
      to: null, at: ((m.sent_at ?? m.created_at) as string),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const joined = c.claimed as boolean;
  const stage = stageOf(kind, c.stage as string);
  const publicPath = shop ? `/stores/${c.slug}` : joined && c.club_slug ? `/c/${c.club_slug}` : `/clubs/${String(c.state ?? "").toLowerCase()}/${c.slug}`;
  const link = shop
    ? joined ? `${SITE}/my/shops/${c.slug}` : `${SITE}/claim/${c.slug}?t=${claimToken(id)}`
    : joined && c.club_slug ? `${SITE}/c/${c.club_slug}/admin` : `${SITE}${publicPath}`;
  const blocked = email ? reasons.get(email.toLowerCase()) ?? (shop && c.unsubscribed ? "unsubscribe" : null) : null;
  const why = !email
    ? "Add an email address under Details to write to them."
    : blocked === "unsubscribe" || blocked === "complaint"
    ? "They unsubscribed, so you can't email them from here."
    : blocked
    ? "Email to this address bounced or is blocked. Add a different one under Details."
    : !shop && !joined && !CLUB_DIRECTORY_PUBLIC
    ? "Club pages are still hidden, so the invite link won't open for them yet. This turns on when clubs go public."
    : null;

  const steps: { label: string; done: boolean; href?: string }[] = shop
    ? [
        { label: "Has a contact email", done: !!email },
        { label: "Contacted", done: !!c.last_contact_at },
        { label: c.claim_waiting ? "Claim is waiting for you" : "Owner claimed the page", done: joined, href: c.claim_waiting ? "/admin/stores" : undefined },
        { label: "Hours added", done: c.has_hours as boolean, href: `/my/shops/${c.slug}` },
        { label: "Description added", done: c.has_description as boolean, href: `/my/shops/${c.slug}` },
      ]
    : [
        { label: "Checked it's active", done: c.club_status === "active" || joined },
        { label: "Contacted", done: !!c.last_contact_at || joined },
        { label: c.claim_to_check ? "Claimed, check it's them" : "Claimed its page", done: joined && !c.claim_to_check, href: joined ? "/admin/clubs" : undefined },
        { label: "First meeting posted", done: (c.meetings as number) > 0 },
        { label: "Members in", done: (c.members as number) > 1 },
        { label: "Taking cards (optional)", done: c.takes_cards as boolean },
      ];

  return (
    <div>
      <Link href={shop ? "/admin/crm" : "/admin/crm/clubs"} className="mb-3 inline-flex items-center gap-1.5 text-sm text-sky-800 hover:underline">
        <ArrowLeft className="h-4 w-4" /> All {kind}s
      </Link>
      <div className={`${CARD} mb-4 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold">{c.name}</h1>
            <p className="text-sm text-slate-600">{[c.city, c.state].filter(Boolean).join(", ") || "No location"}</p>
          </div>
          <Link href={publicPath} target="_blank" className="inline-flex items-center gap-1.5 text-sm text-sky-800 hover:underline">
            See their page <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
        <ol className="mt-4 flex gap-1 overflow-x-auto pb-1" aria-label="Steps">
          {STAGES[kind].filter((s) => !s.side || s.key === stage.key).map((s) => (
            <li
              key={s.key}
              aria-current={s.key === stage.key ? "step" : undefined}
              className={`flex-1 whitespace-nowrap rounded px-3 py-1.5 text-center text-sm ${
                s.key === stage.key ? "bg-sky-700 font-medium text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              {s.label}
            </li>
          ))}
        </ol>
        <StageButtons kind={kind} id={id} joined={joined} manual={(c.manual_stage as string | null) ?? null} clubStatus={shop ? null : (c.club_status as string | null)} autoOn={!!c.auto_on} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <Workspace
          kind={kind} id={id} name={c.name as string} email={email} phone={(c.phone as string | null) ?? null} items={items} cantEmail={why}
          templates={templatesFor(kind, { name: c.name as string, hi: String(c.contact_name ?? "").split(" ")[0], link, joined })}
        />
        <div className="space-y-4">
          <FollowUp kind={kind} id={id} on={(c.follow_up_on as string | null) ?? null} note={(c.follow_up_note as string | null) ?? null} />
          <section className={`${CARD} p-4`}>
            <h2 className="mb-2 font-semibold">{shop ? "Getting this shop on" : "Getting this club going"}</h2>
            <ul className="space-y-1.5 text-sm">
              {steps.map((s) => (
                <li key={s.label} className="flex items-start gap-2">
                  {s.done ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-label="Done" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-label="Not yet" />}
                  {s.href && !s.done ? <Link href={s.href} className="text-sky-800 underline">{s.label}</Link> : <span className={s.done ? "text-slate-600" : ""}>{s.label}</span>}
                </li>
              ))}
            </ul>
            {shop && !joined && (
              <p className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-600">
                {c.auto_on ? `Automatic invites are on. ${c.auto_sent} sent${c.auto_next_at ? `, next around ${day(c.auto_next_at as string)}` : ""}.` : c.auto_sent ? `Automatic invites are off. ${c.auto_sent} sent.` : "Not in the automatic invites."}
              </p>
            )}
            {!shop && (c.watchers as number) > 0 && (
              <p className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-600">
                {c.watchers} {c.watchers === 1 ? "member wants" : "members want"} to know when this club joins.
              </p>
            )}
          </section>
          <DetailsForm
            kind={kind} id={id}
            values={{ contact_name: (c.contact_name as string) ?? "", email: email ?? "", phone: (c.phone as string) ?? "", website: (c.website as string) ?? "" }}
            websiteHref={c.website ? web(c.website as string) : null}
          />
        </div>
      </div>
    </div>
  );
}
