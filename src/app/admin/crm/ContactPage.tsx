import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, Circle, ExternalLink } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { clubClaims } from "@/lib/admin/clubClaims";
import { FIX_KIND, fixesFor, shopOwner } from "@/lib/admin/shopFacts";
import { loadShopDashboard } from "@/lib/stores/dashboard";
import ShopVisibilityToggle from "@/components/stores/ShopVisibilityToggle";
import ShopTypeToggle from "@/components/stores/ShopTypeToggle";
import AdminClaimsList, { type Claim } from "../stores/AdminClaimsList";
import { ClubClaimItem } from "../clubs/ClubClaims";
import { suppressionReasons } from "@/lib/email/suppress";
import { SITE } from "@/lib/email/queue";
import { claimToken } from "@/lib/stores/claimToken";
import { CLUB_DIRECTORY_PUBLIC } from "@/lib/clubs/flags";
import { CARD, STAGES, day, stageOf, type Kind } from "@/lib/crm/stages";
import { templatesFor } from "@/lib/crm/templates";
import { FixCard, NeedsYou, Numbers, type Stat } from "./Panels";
import ReleaseOwner from "./ReleaseOwner";
import Workspace, { type Item } from "./Workspace";
import { DetailsForm, FollowUp, StageButtons } from "./SideForms";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const web = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`);

/** A shop or club that isn't on the contact list anymore, e.g. right after taking it off the directory. */
async function OffTheList({ kind, id }: { kind: Kind; id: string }) {
  const shop = kind === "shop";
  const { data } = await supabaseAdmin.from(shop ? "fish_stores" : "known_clubs").select(shop ? "name, status" : "name").eq("id", id).maybeSingle();
  if (!data) notFound();
  const s = data as unknown as { name: string; status?: string };
  return (
    <div>
      <Link href={shop ? "/admin/crm" : "/admin/crm/clubs"} className="mb-3 inline-flex items-center gap-1.5 text-sm text-sky-800 hover:underline">
        <ArrowLeft className="h-4 w-4" /> All {kind}s
      </Link>
      <div className={`${CARD} p-5`}>
        <h1 className="text-2xl font-semibold">{s.name}</h1>
        {!shop ? (
          <p className="mt-1 text-slate-700">This club is off the list. You can put it back from <Link href="/admin/clubs" className="text-sky-800 underline">all club claims</Link>.</p>
        ) : s.status === "wholesale" ? (
          <>
            <p className="mb-3 mt-1 text-slate-700">This one is on the <Link href="/admin/wholesale" className="text-sky-800 underline">Wholesale list</Link>, so it isn&apos;t in the directory. Your notes are kept.</p>
            <ShopTypeToggle storeId={id} wholesale />
          </>
        ) : s.status === "pending" ? (
          <p className="mt-1 text-slate-700">A member suggested this shop and it isn&apos;t approved yet. Decide on it under <Link href="/admin/pending-shops" className="text-sky-800 underline">Suggested</Link>.</p>
        ) : (
          <>
            <p className="mb-3 mt-1 text-slate-700">This shop is off the directory. Nothing was deleted, and your notes are kept.</p>
            <ShopVisibilityToggle storeId={id} visible={false} />
          </>
        )}
      </div>
    </div>
  );
}

export default async function ContactPage({ kind, id }: { kind: Kind; id: string }) {
  if (!UUID.test(id)) notFound();
  const shop = kind === "shop";
  const { data: c } = await supabaseAdmin.from(shop ? "crm_shops" : "crm_clubs").select("*").eq("id", id).maybeSingle();
  if (!c) return <OffTheList kind={kind} id={id} />;
  const email = (c.email as string | null) ?? null;

  const [{ data: log }, { data: auto }, reasons] = await Promise.all([
    supabaseAdmin.from("crm_log").select("id, type, subject, body, to_email, created_at").eq(shop ? "store_id" : "known_club_id", id).order("created_at", { ascending: false }).limit(200),
    // The automatic sequence, so one timeline shows everything they've had from us.
    shop && email
      ? supabaseAdmin.from("email_queue").select("id, kind, subject, status, sent_at, created_at").eq("to_email", email.toLowerCase()).eq("bulk", true).like("kind", "campaign:%").order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] }),
    email ? suppressionReasons([email]) : Promise.resolve(new Map<string, string>()),
  ]);

  // Shops: claims, fixes and numbers. Clubs: who claimed it, and how the page is doing.
  const supabase = await createClient();
  const claimsBy = async (status: string) => ((await supabase.rpc("admin_store_claims", { p_status: status })).data ?? []).filter((x: Claim) => x.store_id === id) as Claim[];
  const [listing, claims, pastClaims, fixes, dash, clubSide] = await Promise.all([
    shop ? supabaseAdmin.from("fish_stores").select("hours, phone, website, address, claimed_by").eq("id", id).maybeSingle().then((r) => r.data) : null,
    shop && c.claim_waiting ? claimsBy("pending") : [],
    shop ? Promise.all([claimsBy("approved"), claimsBy("rejected")]).then((x) => x.flat()) : [],
    shop ? fixesFor(id) : [],
    shop ? loadShopDashboard(supabase, id) : null,
    shop ? null : clubClaims(id),
  ]);
  const owner = listing?.claimed_by ? await shopOwner(listing.claimed_by as string) : null;
  const openFixes = fixes.filter((f) => f.status === "open").reverse();
  const saysNow = (k: string) => {
    const v = k === "hours" ? listing?.hours : k === "phone" ? listing?.phone : k === "website" ? listing?.website : k === "moved" ? listing?.address : null;
    return typeof v === "string" && v.trim() ? v : null;
  };
  const clubOpen = clubSide?.rows.filter((r) => r.status === "open") ?? [];
  const clubDone = clubSide?.rows.filter((r) => r.status !== "open") ?? [];

  const items: Item[] = [
    ...pastClaims.map((x) => ({
      id: x.id, type: "change" as const, subject: null, to: null, at: x.reviewed_at ?? x.created_at,
      body: `${x.status === "approved" ? "Approved" : "Turned down"} the claim from ${x.user_name}${x.contact_email ? ` (${x.contact_email})` : ""}${x.review_note ? `. Note: ${x.review_note}` : ""}`,
    })),
    ...fixes.filter((f) => f.status !== "open").map((f) => ({
      id: f.id, type: "change" as const, subject: null, to: null, at: f.resolved_at ?? f.created_at,
      body: `${f.status === "done" ? "Fixed" : "Dismissed"} (${FIX_KIND[f.kind] ?? f.kind}): ${f.body}`,
    })),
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
        { label: c.claim_waiting ? "Claim is waiting for you" : "Owner claimed the page", done: joined },
        { label: "Hours added", done: c.has_hours as boolean, href: `/my/shops/${c.slug}` },
        { label: "Description added", done: c.has_description as boolean, href: `/my/shops/${c.slug}` },
      ]
    : [
        { label: "Checked it's active", done: c.club_status === "active" || joined },
        { label: "Contacted", done: !!c.last_contact_at || joined },
        { label: c.claim_to_check ? "Claimed, check it's them" : "Claimed its page", done: joined && !c.claim_to_check },
        { label: "First meeting posted", done: (c.meetings as number) > 0 },
        { label: "Members in", done: (c.members as number) > 1 },
        { label: "Taking cards (optional)", done: c.takes_cards as boolean },
      ];

  const num = (n: number) => n.toLocaleString("en-US");
  const span = (from: number, to: number | undefined, keys: ("views" | "directions" | "calls" | "website")[]) =>
    (dash?.daily ?? []).slice(from, to).reduce((n, d) => n + keys.reduce((m, k) => m + (d[k] ?? 0), 0), 0);
  const taps = ["directions", "calls", "website"] as ("directions" | "calls" | "website")[];
  const stats: Stat[] = shop
    ? dash
      ? [
          { label: "Page views, 30 days", value: num(span(-30, undefined, ["views"])), change: { now: span(-30, undefined, ["views"]), before: span(-60, -30, ["views"]) } },
          {
            label: "Heading to the shop, 30 days", value: num(span(-30, undefined, taps)), change: { now: span(-30, undefined, taps), before: span(-60, -30, taps) },
            sub: `${span(-30, undefined, ["directions"])} directions, ${span(-30, undefined, ["calls"])} calls, ${span(-30, undefined, ["website"])} website`,
          },
          { label: dash.reviews === 1 ? "Review" : "Reviews", value: num(dash.reviews), sub: [dash.rating ? `${Number(dash.rating).toFixed(1)} stars` : "", dash.reviews_30 ? `${dash.reviews_30} new` : ""].filter(Boolean).join(", ") || undefined },
          { label: dash.followers === 1 ? "Follower" : "Followers", value: num(dash.followers), sub: dash.followers_30 ? `${dash.followers_30} new` : undefined },
        ]
      : []
    : joined
    ? [
        { label: c.members === 1 ? "Member" : "Members", value: num(c.members as number) },
        { label: c.meetings === 1 ? "Meeting posted" : "Meetings posted", value: num(c.meetings as number) },
        { label: "Last post", value: day(clubSide?.rows.find((r) => r.status !== "undone")?.lastPost) || "None yet" },
        { label: "Card payments", value: c.takes_cards ? "On" : "Off" },
      ]
    : [];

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

      {(claims.length > 0 || openFixes.length > 0 || clubOpen.length > 0) && (
        <NeedsYou>
          {claims.length > 0 && <AdminClaimsList key={claims.map((x) => x.id).join()} claims={claims} view="pending" onShop />}
          {openFixes.map((f) => <FixCard key={f.id} fix={f} now={saysNow(f.kind)} editHref={c.slug ? `/my/shops/${c.slug}/hours` : null} />)}
          {clubOpen.length > 0 && <ul className="space-y-3">{clubOpen.map((r) => <ClubClaimItem key={r.id} r={r} />)}</ul>}
        </NeedsYou>
      )}
      {stats.length > 0 && (
        <Numbers title="Their page" stats={stats} more={shop && c.slug ? { href: `/my/shops/${c.slug}/insights`, label: "All their numbers" } : undefined} />
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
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
          {shop && (
            <section className={`${CARD} space-y-3 p-4 text-sm`}>
              <h2 className="text-base font-semibold">Listing</h2>
              {owner && (
                <div>
                  <p className="text-slate-600">Owner</p>
                  <p className="font-medium">
                    {owner.username ? <Link href={`/u/${owner.username}`} target="_blank" className="text-sky-800 hover:underline">{owner.name}</Link> : owner.name}
                  </p>
                  {owner.email && <p className="break-all text-slate-700">{owner.email}</p>}
                  <div className="mt-2"><ReleaseOwner storeId={id} shop={c.name as string} owner={owner.name} /></div>
                </div>
              )}
              {c.slug && <Link href={`/my/shops/${c.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sky-800 underline">Edit their page <ExternalLink className="h-3.5 w-3.5" /></Link>}
              <ShopVisibilityToggle storeId={id} visible />
              <ShopTypeToggle storeId={id} wholesale={false} />
            </section>
          )}
          {clubDone.length > 0 && (
            <section>
              <h2 className="mb-2 font-semibold">Who claimed it</h2>
              <ul className="space-y-3">{clubDone.map((r) => <ClubClaimItem key={r.id} r={r} />)}</ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
