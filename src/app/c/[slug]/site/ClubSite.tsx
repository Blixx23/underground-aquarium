import Link from "next/link";
import { BadgeCheck, CalendarDays, Gavel, Home, Info, Lock, MapPin, Settings, Sparkles, Trophy, Users } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import Avatar from "@/components/profile/Avatar";
import ClubEvents, { type ClubEvent } from "../ClubEvents";
import ClubFeed, { type FeedPost } from "./ClubFeed";
import ClubBoards from "./ClubBoards";
import ShareClub from "./ShareClub";
import When from "../auctions/[auction]/When";
import PayDuesButton from "../PayDuesButton";
import PayMembership from "./PayMembership";
import FamilyPlan from "./FamilyPlan";
import JoinClub from "./JoinClub";
import LeaveClub from "./LeaveClub";
import { CLUB_PAGES_PUBLIC } from "@/lib/clubs/site";
import { loadFamily, type FamilyInvite, type FamilyPerson } from "@/lib/clubs/family";
import { loadMembershipTypes } from "@/lib/clubs/membershipTypes";
import { formatPaidThrough, renewalState } from "@/lib/society/renewal";
import { loadBoards, type Board } from "@/lib/clubs/boards";
import type { ClubFeatures, ClubViewer } from "@/lib/clubs/site";
import { CLUB_CARD } from "@/lib/clubs/ui";

/**
 * The club's own website on Underground Aquarium (hidden test build).
 * Tabs: Home (next meeting + feed), Events, About, Members (members only).
 * Officers get one Club HQ button that opens the existing club admin.
 */

export type ClubSiteClub = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  city: string | null;
  state: string | null;
  logo_url: string | null;
  meeting_info: string | null;
  dues_amount_cents: number | null;
  lifetime_dues_amount_cents?: number | null;
  cards_ready?: boolean | null;
  verified_at: string | null;
  /** Stripe payouts in the club's own name also count as Verified. */
  payouts_enabled?: boolean | null;
  features: ClubFeatures;
};

type Tab = "home" | "events" | "auctions" | "boards" | "about" | "members";

const CARD = CLUB_CARD;
const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;

type Person = { id: string; username: string | null; full_name: string | null; avatar_url: string | null };
const nameOf = (p: Person | undefined, fallback: string | null = null) =>
  p?.full_name || p?.username || fallback || "Member";

function eventWhen(iso: string, tz: string | null) {
  try {
    return new Date(iso).toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: tz || "America/Los_Angeles",
      timeZoneName: "short",
    });
  } catch {
    return new Date(iso).toLocaleString("en-US");
  }
}

export default async function ClubSite({
  club,
  viewer,
  tab: rawTab,
  duesJustPaid = false,
}: {
  club: ClubSiteClub;
  viewer: ClubViewer;
  tab: string | undefined;
  duesJustPaid?: boolean;
}) {
  const canSeeMembers = viewer.isMember || viewer.isOfficer;
  const tab: Tab =
    rawTab === "events" || rawTab === "auctions" || rawTab === "boards" || rawTab === "about" || (rawTab === "members" && canSeeMembers)
      ? (rawTab as Tab)
      : "home";
  const base = `/c/${club.slug}`;

  // Upcoming events (also feeds the next-meeting card).
  const cutoff = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
  const { data: eventRows } = await supabaseAdmin
    .from("events")
    .select(
      "id, slug, title, description, starts_at, venue_name, city, state, is_online, online_url, show_in_directory, event_type, cover_image, timezone, series_id"
    )
    .eq("host_club_id", club.id)
    .eq("status", "published")
    .gte("starts_at", cutoff)
    .order("starts_at", { ascending: true })
    .limit(20);
  const events = (eventRows ?? []) as (ClubEvent & { timezone: string | null })[];
  // What's next: a meeting drops off about 4 hours after it starts. If something else comes
  // first, the next meeting still shows under it.
  const ahead = events.filter((e) => Date.parse(e.starts_at) > Date.now() - 4 * 3600_000);
  const nextMeeting = ahead.find((e) => e.event_type !== "event");
  const nextUp = [...new Set([ahead[0], nextMeeting])].filter((e): e is (typeof events)[number] => !!e);

  // Is check-in open right now? Members see it on Home; they still scan the code at the meeting.
  let openCheckin: { title: string | null; mine: boolean } | null = null;
  if (viewer.isMember && rawTab === undefined) {
    const { data: s } = await supabaseAdmin
      .from("club_checkin_sessions")
      .select("id, event_id")
      .eq("club_id", club.id)
      .is("closed_at", null)
      .gt("closes_at", new Date().toISOString())
      .order("opened_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (s) {
      const { count } = await supabaseAdmin
        .from("club_checkins")
        .select("id", { count: "exact", head: true })
        .eq("session_id", s.id)
        .eq("user_id", viewer.userId as string);
      openCheckin = { title: events.find((e) => e.id === s.event_id)?.title ?? null, mine: (count ?? 0) > 0 };
    }
  }

  // Officers and members (names only, never emails).
  const { data: memberRows } = await supabaseAdmin
    .from("club_members")
    .select("user_id, role, officer_title, display_name")
    .eq("club_id", club.id)
    .eq("status", "active");
  const members = memberRows ?? [];
  const officers = members.filter((m) => ["owner", "admin", "officer"].includes(m.role as string));

  // Feed (Home tab only).
  let posts: FeedPost[] = [];
  const peopleIds = new Set<string>(members.map((m) => m.user_id as string).filter(Boolean));
  if (tab === "home") {
    let q = supabaseAdmin
      .from("club_posts")
      .select("id, author_id, body, photos, visibility, status, pinned_at, like_count, comment_count, created_at")
      .eq("club_id", club.id)
      .order("created_at", { ascending: false })
      .limit(40);
    if (!viewer.isMember && !viewer.isOfficer) q = q.eq("visibility", "public");
    const { data: rows } = await q;
    const visible = (rows ?? []).filter(
      (p) =>
        p.status === "published" ||
        (p.status === "pending" && (viewer.isOfficer || p.author_id === viewer.userId))
    );
    const ids = visible.map((p) => p.id as string);

    const [{ data: comments }, { data: myLikes }] = await Promise.all([
      ids.length
        ? supabaseAdmin
            .from("club_post_comments")
            .select("id, post_id, author_id, body, created_at")
            .in("post_id", ids)
            .is("hidden_at", null)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] as { id: string; post_id: string; author_id: string | null; body: string; created_at: string }[] }),
      ids.length && viewer.userId
        ? supabaseAdmin.from("club_post_likes").select("post_id").in("post_id", ids).eq("user_id", viewer.userId)
        : Promise.resolve({ data: [] as { post_id: string }[] }),
    ]);
    for (const p of visible) if (p.author_id) peopleIds.add(p.author_id as string);
    for (const c of comments ?? []) if (c.author_id) peopleIds.add(c.author_id);
    const liked = new Set((myLikes ?? []).map((l) => l.post_id));

    const { data: people } = peopleIds.size
      ? await supabaseAdmin
          .from("profiles")
          .select("id, username, full_name, avatar_url")
          .in("id", Array.from(peopleIds))
      : { data: [] as Person[] };
    const byId = new Map((people ?? []).map((p) => [p.id, p as Person]));

    posts = visible
      .map((p) => {
        const a = byId.get(p.author_id as string);
        return {
          id: p.id as string,
          authorId: (p.author_id as string | null) ?? null,
          authorName: nameOf(a),
          authorAvatar: a?.avatar_url ?? null,
          authorUsername: a?.username ?? null,
          body: (p.body as string) ?? "",
          photos: Array.isArray(p.photos) ? (p.photos as string[]) : [],
          visibility: p.visibility as "public" | "members",
          status: p.status as "published" | "pending",
          pinned: !!p.pinned_at,
          pinnedAt: (p.pinned_at as string | null) ?? null,
          likeCount: (p.like_count as number) ?? 0,
          commentCount: (p.comment_count as number) ?? 0,
          likedByMe: liked.has(p.id as string),
          createdAt: p.created_at as string,
          comments: (comments ?? [])
            .filter((c) => c.post_id === p.id)
            .map((c) => {
              const ca = byId.get(c.author_id ?? "");
              return {
                id: c.id,
                authorId: c.author_id,
                authorName: nameOf(ca),
                authorAvatar: ca?.avatar_url ?? null,
                body: c.body,
                createdAt: c.created_at,
              };
            }),
        };
      })
      // Waiting posts first (for officers), then pinned, then newest.
      .sort((x, y) => {
        if (x.status !== y.status) return x.status === "pending" ? -1 : 1;
        if (x.pinned !== y.pinned) return x.pinned ? -1 : 1;
        if (x.pinned && y.pinned) return (y.pinnedAt ?? "").localeCompare(x.pinnedAt ?? "");
        return y.createdAt.localeCompare(x.createdAt);
      });
  }

  // Club auctions (officers also see drafts).
  let aq = supabaseAdmin
    .from("auctions")
    .select("id, slug, title, status, starts_at, ends_at")
    .eq("club_id", club.id)
    .neq("status", "cancelled")
    .order("starts_at", { ascending: false })
    .limit(30);
  if (!viewer.isOfficer) aq = aq.neq("status", "draft");
  const { data: auctionRows } = await aq;
  const auctions = (auctionRows ?? []) as { id: string; slug: string; title: string; status: string; starts_at: string; ends_at: string }[];

  // The club's own leaderboards: the ones this viewer may see, with at least one row.
  const places: Board["showOn"][] = canSeeMembers ? ["home", "about", "members"] : ["home", "about"];
  const allBoards = (await loadBoards(club.id, places)).filter((b) => b.entries.length > 0);
  const boards =
    tab === "boards" ? allBoards : allBoards.filter((b) => b.showOn === (tab === "events" ? "" : tab));

  // This member's dues standing (About tab).
  let myDues: { tier: string | null; paidThrough: string | null; typeId: string | null } | null = null;
  let myRowId: string | null = null;
  let familyOf: string | null = null;
  if (tab === "about" && viewer.userId && (viewer.isMember || viewer.status === "lapsed")) {
    const { data: me } = await supabaseAdmin
      .from("club_members")
      .select("id, tier, paid_through, membership_type_id, family_primary_id")
      .eq("club_id", club.id)
      .eq("user_id", viewer.userId)
      .maybeSingle();
    myRowId = (me?.id as string | undefined) ?? null;
    if (me?.family_primary_id) {
      const { data: main } = await supabaseAdmin
        .from("club_members")
        .select("user_id, display_name")
        .eq("id", me.family_primary_id)
        .maybeSingle();
      const { data: who } = main?.user_id
        ? await supabaseAdmin.from("profiles").select("full_name, username").eq("id", main.user_id).maybeSingle()
        : { data: null };
      familyOf = (who?.full_name || who?.username || main?.display_name || "another member") as string;
    }
    myDues = me
      ? {
          tier: (me.tier as string | null) ?? null,
          paidThrough: (me.paid_through as string | null) ?? null,
          typeId: (me.membership_type_id as string | null) ?? null,
        }
      : null;
  }
  // The club's own memberships (Adult, Youth, Lifetime...), if it has set them up.
  const memberships = tab === "about" ? await loadMembershipTypes(club.id) : [];
  const duesOpen = !!club.cards_ready && (memberships.length > 0 || (club.dues_amount_cents ?? 0) > 0);
  // The viewer's own family plan, if they pay for a household membership.
  const myTypeRow = memberships.find((t) => t.id === myDues?.typeId);
  let family: { people: FamilyPerson[]; invites: FamilyInvite[] } | null = null;
  if (myRowId && !familyOf && myTypeRow?.household) family = await loadFamily(myRowId);

  // Names for the About and Members tabs.
  let memberPeople = new Map<string, Person>();
  if (tab === "about" || tab === "members") {
    const ids = members.map((m) => m.user_id as string).filter(Boolean);
    const { data: people } = ids.length
      ? await supabaseAdmin.from("profiles").select("id, username, full_name, avatar_url").in("id", ids)
      : { data: [] as Person[] };
    memberPeople = new Map((people ?? []).map((p) => [p.id, p as Person]));
  }

  const tabs: { key: Tab; label: string; icon: typeof Home }[] = [
    { key: "home", label: "Home", icon: Home },
    { key: "events", label: "Events", icon: CalendarDays },
    ...(auctions.length > 0 || viewer.isOfficer ? [{ key: "auctions" as Tab, label: "Auctions", icon: Gavel }] : []),
    ...(allBoards.length > 0 ? [{ key: "boards" as Tab, label: "Boards", icon: Trophy }] : []),
    { key: "about", label: "About", icon: Info },
    ...(canSeeMembers ? [{ key: "members" as Tab, label: "Members", icon: Users }] : []),
  ];
  const where = [club.city, club.state].filter(Boolean).join(", ");
  const paidTypes = club.cards_ready ? (tab === "about" ? memberships : await loadMembershipTypes(club.id)) : [];
  const memberCountNote =
    paidTypes.some((t) => t.price_cents > 0) ? " Dues are on the About tab." : "";

  return (
    <main className="min-h-screen pt-24 pb-28 sm:pt-28 sm:pb-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        {club.features.test ? (
          <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Pretend club for testing. Anyone with the link can see it and try joining.
          </div>
        ) : (
          !CLUB_PAGES_PUBLIC && (
            <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Test version. Only admins and this club&apos;s members can see this page.
            </div>
          )
        )}

        {/* Header */}
        <header className={`${CARD} p-4 sm:p-6`}>
          <div className="flex items-center gap-3 sm:gap-4">
            {club.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={club.logo_url} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover sm:h-16 sm:w-16 sm:rounded-2xl" />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ocean-800 font-serif font-semibold text-xl text-ocean-200 sm:h-16 sm:w-16 sm:rounded-2xl sm:text-2xl">
                {club.name.slice(0, 1)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="break-words font-serif font-semibold text-xl leading-tight text-white sm:text-3xl">{club.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ocean-400 sm:text-sm">
                {where && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {where}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> {members.length} {members.length === 1 ? "member" : "members"}
                </span>
                {club.verified_at || club.payouts_enabled ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <BadgeCheck className="h-3.5 w-3.5" /> Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-ocean-300">
                    <Sparkles className="h-3.5 w-3.5" /> New club
                  </span>
                )}
              </div>
            </div>
            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              <ShareClub name={club.name} path={base} />
            </div>
            {viewer.isOfficer && (
              <Link
                href={`${base}/admin`}
                className="hidden shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500 sm:inline-flex"
              >
                <Settings className="h-4 w-4" /> Club HQ
              </Link>
            )}
          </div>
          {!viewer.isMember && (
            <div className="mt-4 border-t border-ocean-800/60 pt-4">
              <JoinClub
                clubId={club.id}
                clubName={club.name}
                state={viewer.status === "pending" ? "pending" : viewer.status === "lapsed" ? "lapsed" : "none"}
                signedIn={!!viewer.userId}
                loginHref={`/login?next=${encodeURIComponent(base)}`}
                needsOk={!!club.features.join_approval}
              />
              {viewer.status !== "pending" && (
                <p className="mt-2 text-xs text-ocean-400">
                  Members see members-only posts, bid in club auctions and check in at meetings.
                  {memberCountNote}
                </p>
              )}
            </div>
          )}
          <div className="mt-3 flex gap-2 sm:hidden">
            {viewer.isOfficer && (
              <Link
                href={`${base}/admin`}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-medium text-white transition-colors hover:bg-emerald-500"
              >
                <Settings className="h-4 w-4" /> Club HQ
              </Link>
            )}
            <ShareClub name={club.name} path={base} />
          </div>
        </header>
      </div>

      {/* Club menu: stays at the top while you scroll, big enough to tap. */}
      <nav
        aria-label="Club menu"
        className="sticky top-[calc(64px+env(safe-area-inset-top))] z-30 mt-3 border-y border-ocean-800/60 bg-ocean-950/95 backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-3xl px-1 sm:px-6">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <Link
                key={t.key}
                href={t.key === "home" ? base : `${base}?tab=${t.key}`}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 border-b-2 text-[11px] transition-colors sm:flex-none sm:flex-row sm:gap-1.5 sm:px-4 sm:text-sm ${
                  active
                    ? "border-emerald-400 text-white"
                    : "border-transparent text-ocean-400 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5 sm:h-4 sm:w-4" />
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="mx-auto max-w-3xl px-4 sm:px-6">

        {tab === "home" && (
          <div className="mt-5 space-y-5">
            {openCheckin && (
              <p className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {openCheckin.mine
                  ? `You're checked in to ${openCheckin.title ?? "today's meeting"}.`
                  : `Check-in is open for ${openCheckin.title ?? "today's meeting"}. Scan the code at the meeting.`}
              </p>
            )}
            {nextUp.map((e) => (
              <section key={e.id} className={`${CARD} flex items-center gap-4 p-4`}>
                <CalendarDays className="h-8 w-8 shrink-0 text-emerald-300" />
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-ocean-400">
                    {e.event_type === "event" ? "Next event" : "Next meeting"}
                  </p>
                  <p className="font-medium text-white">{e.title}</p>
                  <p className="text-sm text-ocean-300">
                    {eventWhen(e.starts_at, e.timezone)}
                    {e.is_online ? " · Online" : e.venue_name ? ` · ${e.venue_name}` : e.city ? ` · ${e.city}` : ""}
                  </p>
                </div>
                <Link
                  href={`/events/${e.slug}`}
                  className="ml-auto inline-flex min-h-[40px] shrink-0 items-center rounded-xl bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-500"
                >
                  RSVP
                </Link>
              </section>
            ))}
            {!nextMeeting && viewer.isOfficer && (
              <section className={`${CARD} flex flex-wrap items-center gap-3 p-4`}>
                <p className="text-sm text-ocean-300">No meeting scheduled. Add one and it shows here for everyone.</p>
                <Link
                  href={`${base}/admin#hq-checkin`}
                  className="ml-auto inline-flex min-h-[40px] shrink-0 items-center rounded-xl bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-500"
                >
                  Schedule a meeting
                </Link>
              </section>
            )}
            <ClubBoards boards={boards} />
            <ClubFeed
              clubId={club.id}
              clubSlug={club.slug}
              userId={viewer.userId}
              canPost={(viewer.isMember || viewer.isOfficer) && (!club.features.officers_post_only || viewer.isOfficer)}
              canInteract={viewer.isMember || viewer.isOfficer}
              isOfficer={viewer.isOfficer}
              needsApproval={!!club.features.post_approval && !viewer.isOfficer}
              posts={posts}
            />
          </div>
        )}

        {tab === "events" && (
          <div className="mt-5">
            <ClubEvents
              clubId={club.id}
              isOfficer={viewer.isOfficer && viewer.isMember}
              userId={viewer.userId}
              initialEvents={events}
              isTest={!!club.features.test}
            />
          </div>
        )}

        {tab === "auctions" && (
          <div className="mt-5 space-y-3">
            {viewer.isOfficer && (
              <Link
                href={`${base}/admin#hq-auctions`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/40 px-4 text-sm font-medium text-emerald-300 hover:bg-emerald-500/10"
              >
                <Gavel className="h-4 w-4" /> Start an auction
              </Link>
            )}
            {auctions.length === 0 ? (
              <div className={`${CARD} p-8 text-center text-ocean-400`}>No auctions yet.</div>
            ) : (
              <ul className="space-y-2">
                {auctions.map((a) => {
                  const open = a.status === "live" && Date.now() >= Date.parse(a.starts_at);
                  const label =
                    a.status === "draft" ? "Draft" : a.status === "ended" ? "Ended" : open ? "Bidding open" : "Opens soon";
                  return (
                    <li key={a.id}>
                      <Link
                        href={`${base}/auctions/${a.slug}`}
                        className={`${CARD} flex min-h-[64px] items-center gap-3 px-4 py-3 hover:border-emerald-500/40`}
                      >
                        <Gavel className={`h-5 w-5 shrink-0 ${open ? "text-emerald-300" : "text-ocean-500"}`} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-white">{a.title}</p>
                          <p className="text-xs text-ocean-400">
                            {label} · {open ? "first lot ends " : a.status === "ended" ? "ended " : "opens "}
                            <When iso={open || a.status === "ended" ? a.ends_at : a.starts_at} />
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {tab === "boards" && (
          <div className="mt-5">
            {boards.length > 0 ? (
              <ClubBoards boards={boards} />
            ) : (
              <div className={`${CARD} p-8 text-center text-ocean-400`}>No leaderboards yet.</div>
            )}
          </div>
        )}

        {tab === "about" && (
          <div className="mt-5 space-y-5">
            {viewer.isOfficer && (
              <Link href={`${base}/admin#hq-settings`} className="inline-flex min-h-[40px] items-center gap-1.5 text-sm text-emerald-300 hover:underline">
                <Settings className="h-4 w-4" /> Edit your About, meetings, dues and logo in Club HQ
              </Link>
            )}
            <section className={`${CARD} p-5`}>
              <h2 className="mb-2 font-serif font-semibold text-lg text-white">Who we are</h2>
              <p className="whitespace-pre-line text-ocean-200">
                {club.description || "This club hasn't written its About section yet."}
              </p>
            </section>
            {club.meeting_info && (
              <section className={`${CARD} p-5`}>
                <h2 className="mb-2 font-serif font-semibold text-lg text-white">Meetings</h2>
                <p className="whitespace-pre-line text-ocean-200">{club.meeting_info}</p>
              </section>
            )}
            <section id="dues" className={`${CARD} scroll-mt-36 p-5`}>
              <h2 className="mb-2 font-serif font-semibold text-lg text-white">Dues</h2>
              {duesJustPaid && (
                <p className="mb-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
                  Thanks! Your dues are paid. A receipt is on its way to your email.
                </p>
              )}
              {memberships.length > 0 ? (
                <ul className="space-y-1.5">
                  {memberships.map((t) => (
                    <li key={t.id} className="flex items-baseline justify-between gap-3">
                      <span>
                        <span className="text-white">{t.name}</span>
                        {t.description && <span className="block text-xs text-ocean-400">{t.description}</span>}
                      </span>
                      <span className="shrink-0 text-ocean-200">
                        {t.price_cents > 0 ? `${money(t.price_cents)} ${t.period === "lifetime" ? "once" : "a year"}` : "Free"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ocean-200">
                  {club.dues_amount_cents && club.dues_amount_cents > 0
                    ? `${money(club.dues_amount_cents)} a year.`
                    : "This club doesn't charge dues."}
                  {club.lifetime_dues_amount_cents && club.lifetime_dues_amount_cents > 0
                    ? ` Lifetime membership: ${money(club.lifetime_dues_amount_cents)}.`
                    : ""}
                </p>
              )}
              {familyOf && <FamilyPlan clubId={club.id} max={0} people={[]} invites={[]} onPlanOf={familyOf} />}
              {myDues &&
                duesOpen &&
                !familyOf &&
                (() => {
                  const standing = renewalState(myDues.paidThrough);
                  const lifetime = myDues.tier === "lifetime";
                  const myType = memberships.find((t) => t.id === myDues.typeId);
                  const amount = lifetime ? club.lifetime_dues_amount_cents ?? 0 : club.dues_amount_cents ?? 0;
                  if (standing === "current" || (lifetime && myDues.paidThrough && standing !== "lapsed")) {
                    return (
                      <>
                        <p className="mt-3 text-sm text-emerald-300">
                          {myType ? `${myType.name} member. ` : ""}
                          {lifetime ? "Lifetime member." : `You're paid through ${formatPaidThrough(myDues.paidThrough as string)}.`}
                        </p>
                        {family && myTypeRow && (
                          <FamilyPlan clubId={club.id} max={myTypeRow.household_max} people={family.people} invites={family.invites} />
                        )}
                      </>
                    );
                  }
                  return (
                    <div className="mt-3 space-y-2">
                      <p className="text-sm text-amber-200">
                        {standing === "none"
                          ? "You haven't paid dues yet."
                          : standing === "expiring"
                            ? `Your membership runs out ${formatPaidThrough(myDues.paidThrough as string)}. You can renew now.`
                            : "Your membership has run out."}
                      </p>
                      {memberships.length > 0 ? (
                        <PayMembership clubId={club.id} types={memberships} currentTypeId={myDues.typeId} />
                      ) : (
                        amount > 0 && <PayDuesButton clubId={club.id} label={`Pay ${money(amount)} dues`} />
                      )}
                    </div>
                  );
                })()}
            </section>
            {officers.length > 0 && (
              <section className={`${CARD} p-5`}>
                <h2 className="mb-3 font-serif font-semibold text-lg text-white">Officers</h2>
                <ul className="space-y-3">
                  {officers.map((o) => {
                    const p = memberPeople.get(o.user_id as string);
                    const name = nameOf(p, o.display_name as string | null);
                    return (
                      <li key={o.user_id as string} className="flex items-center gap-3">
                        <Avatar name={name} src={p?.avatar_url ?? null} size={36} />
                        <div>
                          <p className="text-white">{name}</p>
                          <p className="text-xs text-ocean-400">
                            {(o.officer_title as string | null) || (o.role === "owner" ? "Organizer" : "Officer")}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            <ClubBoards boards={boards} />
            <section className={`${CARD} p-5`}>
              <h2 className="mb-2 font-serif font-semibold text-lg text-white">New here?</h2>
              <p className="text-ocean-200">
                Come to a meeting. You don&apos;t need to be a member to visit, and nobody expects you to know
                everything. Bring questions, and bring a bag if there&apos;s a swap or auction.
              </p>
            </section>
            {viewer.isMember && viewer.role !== "owner" && <LeaveClub clubId={club.id} clubName={club.name} />}
          </div>
        )}

        {tab === "members" && canSeeMembers && boards.length > 0 && (
          <div className="mt-5">
            <ClubBoards boards={boards} />
          </div>
        )}
        {tab === "members" && canSeeMembers && (
          <section className={`${CARD} mt-5 p-5`}>
            <h2 className="mb-1 flex items-center gap-2 font-serif font-semibold text-lg text-white">
              <Lock className="h-4 w-4 text-ocean-400" /> Members
            </h2>
            <p className="mb-4 text-xs text-ocean-400">Only club members can see this list.</p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {members.map((m) => {
                const p = memberPeople.get(m.user_id as string);
                const name = nameOf(p, m.display_name as string | null);
                const role =
                  (m.officer_title as string | null) ||
                  (m.role === "owner" ? "Organizer" : m.role === "admin" || m.role === "officer" ? "Officer" : null);
                const inner = (
                  <>
                    <Avatar name={name} src={p?.avatar_url ?? null} size={32} />
                    <span className="min-w-0">
                      <span className="block truncate text-ocean-100">{name}</span>
                      {role && <span className="block text-xs text-amber-200">{role}</span>}
                    </span>
                  </>
                );
                return (
                  <li key={m.user_id as string}>
                    {p?.username ? (
                      <Link href={`/u/${p.username}`} className="flex items-center gap-3 hover:text-white">
                        {inner}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
