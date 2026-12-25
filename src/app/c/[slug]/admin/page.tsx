import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ShieldAlert,
  ClipboardCheck,
  ListChecks,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe/server";
import { SOCIETY_SLUG } from "@/lib/config";
import MemberManager from "./MemberManager";
import ClubPayoutButton from "./ClubPayoutButton";
import ClubSettings from "./ClubSettings";
import ClubRequests from "./ClubRequests";
import AdminSections, { type AdminSection } from "./AdminSections";
import BoardsEditor from "./BoardsEditor";
import CheckinPanel, { type CheckinHistory } from "./CheckinPanel";
import AuctionsPanel, { type HqAuction } from "./AuctionsPanel";
import FeedPanel from "./FeedPanel";
import SetupChecklist, { type SetupStep } from "./SetupChecklist";
import PromotePanel from "./PromotePanel";
import HandOverClub from "./HandOverClub";
import type { ClubEvent } from "../ClubEvents";
import AdminShell from "@/components/admin/AdminShell";
import MembershipTypesEditor from "./MembershipTypesEditor";
import { loadMembershipTypes } from "@/lib/clubs/membershipTypes";
import { clubAcceptedTerms, refreshCardsReady, stripeDetailsSubmitted } from "@/lib/auctions/payments";
import { VERIFY_AT } from "@/lib/clubs/checkin";
import { loadBoards } from "@/lib/clubs/boards";
import { readFeatures } from "@/lib/clubs/site";

export const metadata: Metadata = { title: "Club HQ" };

export default async function ClubAdminPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/c/${slug}/admin`)}`);

  const { data: club } = await supabase
    .from("clubs")
    .select(
      "id, name, slug, description, city, state, logo_url, is_public, approved, contact_name, contact_email, contact_phone, public_url, meeting_info, nonprofit_info, stripe_account_id, dues_amount_cents, family_dues_amount_cents, family_max, lifetime_dues_amount_cents, payouts_enabled, features"
    )
    .eq("slug", slug)
    .maybeSingle();
  if (!club) notFound();

  const { data: me } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", club.id)
    .eq("user_id", user.id)
    .maybeSingle();
  const role = me?.role ?? null;
  const isOfficer = role === "owner" || role === "admin" || role === "officer";

  if (!isOfficer) {
    return (
      <main className="min-h-screen pt-28 pb-20 px-6">
        <div className="max-w-md mx-auto text-center py-20">
          <ShieldAlert className="w-10 h-10 text-ocean-600 mx-auto mb-4" />
          <h1 className="font-serif font-semibold text-2xl text-white mb-2">
            Officers only
          </h1>
          <p className="text-ocean-400 mb-6">
            You don&apos;t have permission to manage this club.
          </p>
          <Link
            href={`/c/${slug}`}
            className="inline-flex items-center gap-2 text-ocean-300 hover:text-ocean-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to {club.name}
          </Link>
        </div>
      </main>
    );
  }

  const { data: members } = await supabase
    .from("club_members")
    .select(
      "id, user_id, role, status, tier, honorary, officer_title, family_primary_id, display_name, email, paid_through, joined_at, membership_type_id"
    )
    .eq("club_id", club.id)
    .order("joined_at", { ascending: true });

  // Look up usernames for members who have an account, so they show a real
  // name instead of the generic fallback.
  const memberList = members ?? [];
  const userIds = memberList
    .map((m) => m.user_id)
    .filter((x): x is string => Boolean(x));
  let nameById: Record<string, string> = {};
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", userIds);
    nameById = Object.fromEntries(
      (profiles ?? []).map((p) => [p.id as string, p.username as string])
    );
  }
  const enriched = memberList.map((m) => ({
    ...m,
    account_name: m.user_id ? nameById[m.user_id] ?? null : null,
  }));
  // Pull the officer-only application details for ALL members — used both in
  // the requests card and in the roster, so officers can reach approved members.
  const dById: Record<
    string,
    {
      phone: string | null;
      experience: string | null;
      interests: string | null;
      note: string | null;
      address: string | null;
      heard_about: string | null;
    }
  > = {};
  if (enriched.length > 0) {
    const { data: details } = await supabase
      .from("club_member_details")
      .select(
        "member_id, phone, experience, interests, note, address_line1, address_line2, city, state, postal_code, heard_about"
      )
      .in(
        "member_id",
        enriched.map((m) => m.id)
      );
    for (const d of details ?? []) {
      dById[d.member_id as string] = {
        phone: d.phone ?? null,
        experience: d.experience ?? null,
        interests: d.interests ?? null,
        note: d.note ?? null,
        address: d.address_line1
          ? [
              [d.address_line1, d.address_line2].filter(Boolean).join(", "),
              [d.city, [d.state, d.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", "),
            ].join(", ")
          : null,
        heard_about: d.heard_about ?? null,
      };
    }
  }
  const withDetails = enriched.map((m) => ({
    ...m,
    phone: dById[m.id]?.phone ?? null,
    experience: dById[m.id]?.experience ?? null,
    interests: dById[m.id]?.interests ?? null,
    note: dById[m.id]?.note ?? null,
    address: dById[m.id]?.address ?? null,
    heard_about: dById[m.id]?.heard_about ?? null,
  }));
  const pendingDetailed = withDetails.filter((m) => m.status === "pending");
  const roster = withDetails.filter((m) => m.status !== "pending");

  // Which roster members have paid online at least once. For them, the renewal
  // date is system-managed and locked from manual editing. We match by member
  // id OR by the same user in this club, in case a payment row lacks member_id.
  const { data: paidRows } = await supabaseAdmin
    .from("dues_payments")
    .select("member_id, user_id")
    .eq("club_id", club.id);
  const paidMemberIds = new Set<string>();
  const paidUserIds = new Set<string>();
  for (const r of paidRows ?? []) {
    if (r.member_id) paidMemberIds.add(r.member_id as string);
    if (r.user_id) paidUserIds.add(r.user_id as string);
  }
  const rosterWithPaid = roster.map((m) => ({
    ...m,
    paid_online:
      paidMemberIds.has(m.id) ||
      (m.user_id ? paidUserIds.has(m.user_id) : false),
  }));

  // Reflect the club's live Stripe status (same approach as the seller payouts
  // page): if onboarding looks done, flip "Connected" without depending on a
  // connected-account webhook. Uses the same condition as the webhook.
  let payoutsEnabled = Boolean(club.payouts_enabled);
  if (club.stripe_account_id && !payoutsEnabled) {
    try {
      const account = await stripe.accounts.retrieve(club.stripe_account_id);
      if (account.details_submitted && account.payouts_enabled) {
        payoutsEnabled = true;
        await supabaseAdmin
          .from("clubs")
          .update({ payouts_enabled: true })
          .eq("id", club.id);
      }
    } catch (e) {
      console.error("Club Stripe status check failed:", e);
    }
  }

  const payoutStatus: "none" | "incomplete" | "active" = !club.stripe_account_id
    ? "none"
    : payoutsEnabled
    ? "active"
    : "incomplete";

  // The breeder award program is the Society's own. Local clubs run their own programs
  // and only get simple leaderboards (planned), so they never see the points system.
  const isSociety = slug === SOCIETY_SLUG;
  const { count: pendingAwards } = isSociety
    ? await supabase
        .from("club_award_submissions")
        .select("id", { count: "exact", head: true })
        .eq("club_id", club.id)
        .eq("status", "pending")
    : { count: 0 };

  const canManageClub = role === "owner" || role === "admin";
  const duesLabel =
    club.dues_amount_cents > 0
      ? `$${(club.dues_amount_cents / 100).toFixed(2)} to join`
      : "Free to join";

  // Build the collapsible tiles. Members live above this, always open.
  const sections: AdminSection[] = [];

  if (canManageClub) {
    sections.push({
      key: "settings",
      title: "Club settings",
      subtitle: !isSociety && readFeatures(club.features).beta ? "Name, logo, description and meetings" : "Name, logo, description and dues",
      slot: (
        <ClubSettings
          club={{
            id: club.id,
            name: club.name,
            description: club.description,
            city: club.city,
            state: club.state,
            logo_url: club.logo_url,
            is_public: club.is_public,
            approved: club.approved,
            contact_name: club.contact_name,
            contact_email: club.contact_email,
            contact_phone: club.contact_phone,
            public_url: club.public_url,
            meeting_info: club.meeting_info,
            nonprofit_info: club.nonprofit_info,
            dues_amount_cents: club.dues_amount_cents,
            family_dues_amount_cents: club.family_dues_amount_cents,
            family_max: club.family_max,
            lifetime_dues_amount_cents: club.lifetime_dues_amount_cents,
          }}
          // Local clubs set prices as membership types in the Dues section instead.
          hideDues={!isSociety && readFeatures(club.features).beta}
        />
      ),
    });
  }

  if (pendingDetailed.length > 0) {
    sections.push({
      key: "requests",
      title: "Member requests",
      subtitle: "Applications awaiting your approval",
      badge: { text: String(pendingDetailed.length), tone: "amber" },
      slot: <ClubRequests requests={pendingDetailed} />,
    });
  }

  // Local clubs in the test build collect dues on their own Stripe (the same account as auctions).
  const ownStripeDues = !isSociety && readFeatures(club.features).beta;
  if (ownStripeDues) {
    const { data: own } = await supabaseAdmin
      .from("clubs")
      .select("stripe_standard_account_id, cards_ready")
      .eq("id", club.id)
      .maybeSingle();
    const ready = !!own?.cards_ready;
    const types = await loadMembershipTypes(club.id, true);
    const activeTypes = types.filter((t) => t.active);
    const priceLine = activeTypes
      .slice(0, 3)
      .map((t) => `${t.name} $${(t.price_cents / 100).toFixed(t.price_cents % 100 ? 2 : 0)}`)
      .join(", ");
    sections.push({
      key: "dues",
      title: "Dues and memberships",
      subtitle: activeTypes.length ? priceLine + (activeTypes.length > 3 ? "..." : "") : "Free to join",
      badge: ready && activeTypes.length ? { text: "Collecting", tone: "emerald" } : { text: "Not set up", tone: "ocean" },
      slot: (
        <div className="space-y-4 text-sm">
          <p className="text-ocean-300">
            Members pay dues by card on your club&apos;s About tab, straight to your club&apos;s Stripe (the same account
            as auctions). Each member&apos;s membership and paid-through date show in the Members list above, and yearly
            memberships can be renewed in the 30 days before they run out.
          </p>
          <MembershipTypesEditor clubId={club.id} types={types} />
          {!ready && (
            <p className="text-amber-200">
              To collect dues, connect your club&apos;s Stripe in{" "}
              <a href="#hq-auctions" className="underline">
                Auctions
              </a>
              .
            </p>
          )}
          {ready && activeTypes.length > 0 && <p className="text-emerald-300">All set. Members can pay dues now.</p>}
        </div>
      ),
    });
  } else sections.push({
    key: "dues",
    title: "Dues & payouts",
    subtitle: duesLabel,
    badge:
      payoutStatus === "active"
        ? { text: "Connected", tone: "emerald" }
        : payoutStatus === "incomplete"
        ? { text: "Finish setup", tone: "amber" }
        : { text: "Not set up", tone: "ocean" },
    slot: (
      <div>
        <p className="text-sm text-ocean-400">
          {club.dues_amount_cents > 0
            ? `Members pay $${(club.dues_amount_cents / 100).toFixed(2)} to join.`
            : "Dues are free for this club."}
        </p>
        {payoutStatus === "active" && (
          <p className="text-sm text-emerald-300 mt-2">
            Connected. Your club can collect dues.
          </p>
        )}
        {payoutStatus === "incomplete" && (
          <p className="text-sm text-amber-300 mt-2">
            Setup started but not finished. Pick up where you left off.
          </p>
        )}
        {payoutStatus === "none" && (
          <p className="text-sm text-ocean-400 mt-2">
            Connect a bank account to start collecting dues.
          </p>
        )}
        <div className="mt-4">
          <ClubPayoutButton
            clubId={club.id}
            label={
              payoutStatus === "active"
                ? "Update payout details"
                : payoutStatus === "incomplete"
                ? "Finish setup"
                : "Set up dues collection"
            }
          />
        </div>
      </div>
    ),
  });

  // Local clubs (in the test build) keep their own leaderboards instead of a points system.
  if (!isSociety && readFeatures(club.features).beta) {
    const boards = await loadBoards(club.id);
    const boardMembers = enriched
      .filter((m) => m.user_id && m.status === "active")
      .map((m) => ({
        userId: m.user_id as string,
        name: (m.display_name as string | null) || nameById[m.user_id as string] || "Member",
      }));
    // The club feed: posting rules, and posts waiting for an officer.
    const feats = readFeatures(club.features);
    const { count: pendingPosts } = await supabaseAdmin
      .from("club_posts")
      .select("id", { count: "exact", head: true })
      .eq("club_id", club.id)
      .eq("status", "pending");
    sections.push({
      key: "feed",
      title: "Joining and posts",
      subtitle: pendingPosts ? `${pendingPosts} posts waiting for your OK` : "Who can join and post, and approvals",
      accent: "amber",
      slot: (
        <FeedPanel
          clubId={club.id}
          clubSlug={slug}
          postApproval={!!feats.post_approval}
          officersPostOnly={!!feats.officers_post_only}
          joinApproval={!!feats.join_approval}
          pending={pendingPosts ?? 0}
        />
      ),
    });

    // Meetings: the calendar, attendance, and the no-money road to Verified.
    const { data: sess } = await supabaseAdmin
      .from("club_checkin_sessions")
      .select("id, event_id, opened_at, closes_at, closed_at")
      .eq("club_id", club.id)
      .order("opened_at", { ascending: false })
      .limit(12);
    const openSession = (sess ?? []).find(
      (x) => !x.closed_at && new Date(x.closes_at as string).getTime() > Date.now()
    );
    const past = (sess ?? []).filter((x) => x.id !== openSession?.id);
    const { data: checks } = past.length
      ? await supabaseAdmin.from("club_checkins").select("session_id").in("session_id", past.map((x) => x.id as string))
      : { data: [] as { session_id: string }[] };
    const { data: meetingRows } = await supabaseAdmin
      .from("events")
      .select(
        "id, slug, title, description, starts_at, venue_name, city, state, is_online, online_url, show_in_directory, event_type, cover_image, series_id"
      )
      .eq("host_club_id", club.id)
      .eq("status", "published")
      .gte("starts_at", new Date(Date.now() - 12 * 3600_000).toISOString())
      .order("starts_at", { ascending: true })
      .limit(20);
    const meetings = (meetingRows ?? []) as ClubEvent[];
    const sessEvents = (sess ?? []).map((x) => x.event_id as string | null).filter((x): x is string => !!x);
    const { data: titled } = sessEvents.length
      ? await supabaseAdmin.from("events").select("id, title").in("id", sessEvents)
      : { data: [] as { id: string; title: string }[] };
    const titleOf = new Map((titled ?? []).map((e) => [e.id as string, e.title as string]));
    const history: CheckinHistory[] = past.map((x) => ({
      id: x.id as string,
      openedAt: x.opened_at as string,
      title: titleOf.get((x.event_id as string | null) ?? "") ?? null,
      count: (checks ?? []).filter((c) => c.session_id === x.id).length,
    }));
    const { data: vrow } = await supabaseAdmin.from("clubs").select("verified_at").eq("id", club.id).maybeSingle();
    sections.push({
      key: "checkin",
      title: "Meetings",
      subtitle: openSession
        ? "Check-in is open now"
        : meetings[0]
          ? `Next: ${meetings[0].title}`
          : "Schedule meetings and check members in",
      accent: "emerald",
      slot: (
        <CheckinPanel
          clubId={club.id}
          clubSlug={slug}
          userId={user.id}
          meetings={meetings}
          isTest={!!feats.test}
          openSessionId={(openSession?.id as string | undefined) ?? null}
          openTitle={titleOf.get((openSession?.event_id as string | null | undefined) ?? "") ?? null}
          history={history}
          verified={!!vrow?.verified_at || !!club.payouts_enabled}
          verifyAt={VERIFY_AT}
        />
      ),
    });

    const { data: aRows } = await supabaseAdmin
      .from("auctions")
      .select("id, slug, title, status, starts_at")
      .eq("club_id", club.id)
      .order("starts_at", { ascending: false })
      .limit(20);
    const hqAuctions: HqAuction[] = (aRows ?? []).map((a) => ({
      id: a.id as string,
      slug: a.slug as string,
      title: a.title as string,
      status: a.status as string,
      startsAt: a.starts_at as string,
    }));
    // The club's own Stripe for card-only auctions. Ask Stripe again until it's ready.
    const { data: stripeRow } = await supabaseAdmin
      .from("clubs")
      .select("stripe_standard_account_id, cards_ready")
      .eq("id", club.id)
      .maybeSingle();
    const hasStripe = !!stripeRow?.stripe_standard_account_id;
    const cardsReady = hasStripe && (stripeRow?.cards_ready ? true : await refreshCardsReady(club.id));
    const terms = await clubAcceptedTerms(club.id);
    // Finished Stripe's form but Stripe hasn't switched cards on yet: show "under review", not "finish".
    const stripeReviewing = hasStripe && !cardsReady && (await stripeDetailsSubmitted(club.id));
    sections.push({
      key: "auctions",
      title: "Auctions",
      subtitle: "Online auctions your members list in and bid on",
      accent: "emerald",
      slot: (
        <AuctionsPanel
          clubId={club.id}
          clubSlug={slug}
          auctions={hqAuctions}
          hasStripe={hasStripe}
          cardsReady={cardsReady}
          canConnect={canManageClub}
          termsAcceptedAt={terms?.at ?? null}
          stripeReviewing={stripeReviewing}
        />
      ),
    });

    sections.push({
      key: "boards",
      title: "Leaderboards",
      subtitle: "Your club's own programs, shown on your page",
      accent: "amber",
      slot: <BoardsEditor clubId={club.id} boards={boards} members={boardMembers} />,
    });

    sections.push({
      key: "promote",
      title: "Promote",
      subtitle: "Posters with QR codes for sign-ups and check-in",
      accent: "emerald",
      slot: <PromotePanel clubName={club.name} clubSlug={slug} />,
    });
  }

  if (isSociety) sections.push({
    key: "awards",
    title: "Breeder Award Program",
    subtitle: "Submissions and species point list",
    accent: "amber",
    badge:
      pendingAwards && pendingAwards > 0
        ? { text: String(pendingAwards), tone: "amber" }
        : undefined,
    slot: (
      <div>
        <p className="text-sm text-ocean-400 mb-4">
          Review members&apos; submissions and manage the species point list.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/c/${slug}/awards/review`}
            className="inline-flex items-center gap-2 rounded-xl bg-ocean-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-ocean-600 transition-colors"
          >
            <ClipboardCheck className="w-4 h-4" /> Review submissions
            {pendingAwards && pendingAwards > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-ocean-950">
                {pendingAwards}
              </span>
            ) : null}
          </Link>
          <Link
            href={`/c/${slug}/awards/list`}
            className="inline-flex items-center gap-2 rounded-xl border border-ocean-700/60 px-4 py-1.5 text-sm font-medium text-ocean-200 hover:bg-ocean-800/60 transition-colors"
          >
            <ListChecks className="w-4 h-4" /> Point list
          </Link>
        </div>
      </div>
    ),
  });

  // Local clubs' own membership types, for the plan column in the Members list.
  const memberTypes = !isSociety && readFeatures(club.features).beta ? await loadMembershipTypes(club.id) : [];

  if (role === "owner" && !isSociety && readFeatures(club.features).beta) {
    sections.push({
      key: "owner",
      title: "Change the owner",
      subtitle: "Hand the club to someone else",
      slot: (
        <HandOverClub
          clubId={club.id}
          members={memberList
            .filter((m) => m.user_id && m.user_id !== user.id && m.status === "active")
            .map((m) => ({ id: m.id as string, name: (m.display_name as string | null) || nameById[m.user_id as string] || "Member" }))
            .sort((a, b) => a.name.localeCompare(b.name))}
        />
      ),
    });
  }

  const hqMenu = [{ key: "members", title: "Members" }, ...sections.map((x) => ({ key: x.key, title: x.title }))];

  // First steps for a new local club (test build only).
  let setupSteps: SetupStep[] = [];
  if (!isSociety && readFeatures(club.features).beta) {
    const now = new Date().toISOString();
    const [{ count: postCount }, { count: eventCount }, { count: memberCount }, { data: cardRow }] = await Promise.all([
      supabaseAdmin.from("club_posts").select("id", { count: "exact", head: true }).eq("club_id", club.id),
      supabaseAdmin.from("events").select("id", { count: "exact", head: true }).eq("host_club_id", club.id).gte("starts_at", now),
      supabaseAdmin.from("club_members").select("id", { count: "exact", head: true }).eq("club_id", club.id).eq("status", "active"),
      supabaseAdmin.from("clubs").select("cards_ready").eq("id", club.id).maybeSingle(),
    ]);
    const page = `/c/${slug}`;
    setupSteps = [
      { key: "about", label: "Say who you are", hint: "A few lines about your club, plus your logo.", href: "#hq-settings", done: !!club.description && !!club.logo_url },
      { key: "meet", label: "Add when and where you meet", hint: "Shows on your About tab for new folks.", href: "#hq-settings", done: !!club.meeting_info },
      { key: "event", label: "Put your next meeting on the calendar", hint: "Members can RSVP. Set it to repeat monthly.", href: "#hq-checkin", done: (eventCount ?? 0) > 0 },
      { key: "post", label: "Write a welcome post", hint: "Your Home tab feed. Pin it so it stays on top.", href: page, done: (postCount ?? 0) > 0 },
      { key: "members", label: "Invite your members", hint: "Add people who already have an account, or by email.", href: "#hq-members", done: (memberCount ?? 0) > 1 },
      { key: "stripe", label: "Connect Stripe for dues and auctions", hint: "Needed to take dues or run online auctions by card.", href: "#hq-auctions", done: !!cardRow?.cards_ready },
      { key: "dues", label: "Set your memberships and dues", hint: "Like Adult $30 a year, Youth $15. Skip it if you're free to join.", href: "#hq-dues", done: memberTypes.length > 0 },
    ];
  }

  // Site admins reach the Society from the admin menu, so they get the admin's light frame around it.
  // Officers who aren't site admins, and every other club, keep the normal site look.
  const { data: viewer } = isSociety
    ? await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle()
    : { data: null };
  const inAdmin = !!viewer?.is_admin;

  const content = (
    <main className="min-h-screen pt-24 pb-28 sm:pt-28 sm:pb-20">
      <div className={inAdmin ? "" : "mx-auto max-w-4xl px-4 sm:px-6"}>
        <div className={inAdmin ? "hidden" : "mb-3 flex items-center justify-between gap-3"}>
          <Link
            href={`/c/${slug}`}
            className="inline-flex min-h-[44px] min-w-0 items-center gap-1.5 text-sm text-ocean-400 transition-colors hover:text-ocean-200"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" /> <span className="truncate">Back to {club.name}</span>
          </Link>
        </div>
        <h1 className="font-serif font-semibold text-2xl text-white sm:text-3xl">{inAdmin ? "The Society" : isSociety ? "Club admin" : "Club HQ"}</h1>
        {inAdmin && (
          <p className="text-slate-600">
            Members, dues, settings and awards. <Link href={`/c/${slug}`} target="_blank" className="text-sky-800 underline">See the club page</Link>
          </p>
        )}
      </div>

      {/* Club HQ menu: jump straight to a section. Stays at the top while you scroll. */}
      <nav
        aria-label="Club HQ menu"
        className={
          inAdmin
            ? "mb-6 mt-3 bg-slate-50 lg:sticky lg:top-0 lg:z-30"
            : "sticky top-[calc(64px+env(safe-area-inset-top))] z-30 mt-3 mb-6 border-y border-ocean-800/60 bg-ocean-950/95 backdrop-blur-xl"
        }
      >
        <div className={`flex gap-2 overflow-x-auto py-2.5 ${inAdmin ? "" : "mx-auto max-w-4xl px-4 sm:px-6"}`}>
          {hqMenu.map((m) => (
            <a
              key={m.key}
              href={`#hq-${m.key}`}
              className="inline-flex min-h-[36px] shrink-0 items-center rounded-xl border border-ocean-700/60 px-3.5 text-sm text-ocean-200 transition-colors hover:bg-ocean-800/60 hover:text-white"
            >
              {m.title}
            </a>
          ))}
        </div>
      </nav>

      <div className={inAdmin ? "" : "mx-auto max-w-4xl px-4 sm:px-6"}>
        <SetupChecklist steps={setupSteps} clubId={club.id} />

        {/* Members — first and open */}
        <section id="hq-members" className="mb-10 scroll-mt-36">
          <h2 className="text-white font-medium mb-1 flex items-center gap-2">
            <Users className="w-5 h-5 text-ocean-300" /> Members
          </h2>
          <p className="text-ocean-400 mb-4 text-sm">
            Add members, set their plan, role, and status, or remove them.
            Search by name, username, email, or phone. The owner row is locked.
            Dues are paid online. Each member&apos;s row shows whether they&apos;re
            paid, owe, or are covered.
          </p>
          <MemberManager
            clubId={club.id}
            viewerRole={role as string}
            clubHasDues={(club.dues_amount_cents ?? 0) > 0 || memberTypes.length > 0}
            membershipTypes={memberTypes.length ? memberTypes.map((t) => ({ id: t.id, name: t.name })) : undefined}
            initialMembers={rosterWithPaid}
          />
        </section>

        {/* Everything else — tiles that open when selected */}
        <h2 className="text-white font-medium mb-3">Manage</h2>
        <AdminSections sections={sections} />
      </div>
    </main>
  );
  return inAdmin ? <AdminShell>{content}</AdminShell> : content;
}
