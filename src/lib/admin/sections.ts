import {
  Trophy, Inbox, Mail, Store, Flag, Fish,
  GraduationCap, Users, Contact, BarChart3, LifeBuoy,
  CalendarDays, Bot, Award, Bell,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SOCIETY_CLUB_PATH, SOCIETY_NAME } from "@/lib/config";

/**
 * THE list of admin sections. Everything else reads from here:
 *   - the side menu (AdminNav) and its badges
 *   - the dashboard (only what's waiting)
 *   - the waiting counts (lib/admin/pending.ts)
 *   - the AI team: its list of queues, the live counts in the morning
 *     session, and the admin links findings point to
 *
 * Adding a new admin page? Add it here and it's connected everywhere.
 * scripts/check-admin-sections.mjs runs before every build and fails the
 * build if a folder under src/app/admin isn't listed (as href or in also).
 *
 * A queue is anything that waits on a person. Give it the table and the
 * filter that means "waiting", and it gets counted, badged, shown on the
 * dashboard and checked by the morning session automatically.
 */

export type Queue = {
  /** Plain name, used on the dashboard and in the AI team's brief. */
  label: string;
  table: string;
  /** Column = value filters that mean "waiting". */
  where?: [column: string, value: string | boolean][];
  /** Column in (values) filter. */
  whereIn?: [column: string, values: string[]];
  /** Columns that must be empty (e.g. done_at, for things not finished yet). */
  whereNull?: string[];
  /** A date column that must be today or earlier (Los Angeles time), for "due soon" reminders. */
  onOrBeforeToday?: string;
  /** Only rows for the Society club (filters club_id). */
  society?: boolean;
  /** Column holding when the item arrived, for "oldest waiting". Defaults to created_at. */
  since?: string;
  /** Where it's handled, if not the section's own page. */
  href?: string;
};

export type GroupKey = "today" | "shops" | "community" | "content" | "email" | "society" | "help";

export const GROUPS: { key: GroupKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "shops", label: "Shops" },
  { key: "community", label: "Community" },
  { key: "content", label: "Content" },
  { key: "email", label: "Email" },
  { key: "society", label: "Society" },
  { key: "help", label: "Help" },
];

export type AdminSection = {
  href: string;
  label: string;
  /** Short line under the menu label. */
  sub: string;
  /** One sentence for the dashboard and the AI team. */
  about: string;
  group: GroupKey;
  Icon: LucideIcon;
  exact?: boolean;
  /** Other admin pages this menu item covers, shown as tabs on the page. */
  also?: { href: string; label: string }[];
  /** Tab label for this page when it has `also` tabs. */
  tab?: string;
  queues?: Queue[];
};

export const ADMIN_SECTIONS: AdminSection[] = [
  // Today. The Inbox is every queue in one list, oldest first.
  {
    href: "/admin", label: "Inbox", sub: "Everything waiting on you", group: "today", Icon: Inbox, exact: true,
    about: "Everything waiting on you, in one place, plus everything that expires (domains, the DMCA agent, subscriptions).",
    tab: "Waiting",
    also: [{ href: "/admin/renewals", label: "Renewals" }],
    queues: [
      {
        label: "Renewals coming up",
        table: "renewals",
        onOrBeforeToday: "remind_on",
        since: "remind_on",
        href: "/admin/renewals",
      },
    ],
  },
  {
    href: "/admin/ops", label: "AI team", sub: "Brief, findings, workers", group: "today", Icon: Bot,
    about: "The morning brief and the AI team's findings to approve.",
    queues: [{ label: "AI team findings", table: "ops_findings", whereIn: ["status", ["new", "open"]] }],
  },
  // Its Shops and Clubs tabs are drawn by the CRM itself (light theme), so they aren't in `also`.
  {
    href: "/admin/crm", label: "CRM", sub: "Shops and clubs", group: "today", Icon: Contact,
    about: "Chris's contacts: every shop and club, where each one stands, notes, calls, follow-ups and one-to-one emails.",
    queues: [
      { label: "Shop follow-ups", table: "crm_records", where: [["kind", "shop"]], onOrBeforeToday: "follow_up_on", since: "follow_up_on", href: "/admin/crm?due=1" },
      { label: "Club follow-ups", table: "crm_records", where: [["kind", "club"]], onOrBeforeToday: "follow_up_on", since: "follow_up_on", href: "/admin/crm/clubs?due=1" },
    ],
  },
  {
    href: "/admin/certificate-orders", label: "Certificate orders", sub: "Printed and framed", group: "today", Icon: Award,
    about: "Printed and framed certificate orders to print, ship, mark shipped or refund.",
    queues: [{ label: "Certificates to ship", table: "certificate_print_orders", where: [["status", "paid"]], since: "paid_at" }],
  },
  {
    href: "/admin/site-stats", label: "Stats", sub: "Members and shops", group: "today", Icon: BarChart3,
    about: "Sign-ups and members, and how every shop is doing.",
    tab: "Members",
    also: [{ href: "/admin/shop-stats", label: "Shops" }],
  },

  // Shops: one item, a tab per job.
  {
    href: "/admin/shops", label: "Shops", sub: "New, claims, fixes, wholesale", group: "shops", Icon: Store,
    about:
      "Every shop in the directory (open its dashboard, show or hide it), plus tabs for shops members suggested, owners claiming a listing, wrong hours or closed shops flagged by shoppers, and wholesale-only businesses kept off the directory.",
    tab: "All shops",
    also: [
      { href: "/admin/pending-shops", label: "New" },
      { href: "/admin/stores", label: "Claims" },
      { href: "/admin/store-fixes", label: "Fixes" },
      { href: "/admin/wholesale", label: "Wholesale" },
    ],
    queues: [
      { label: "Suggested shops", table: "fish_stores", where: [["status", "pending"]], href: "/admin/pending-shops" },
      { label: "Store claims", table: "store_claims", where: [["status", "pending"]], href: "/admin/stores" },
      { label: "Shop fixes", table: "store_edit_suggestions", where: [["status", "open"]], href: "/admin/store-fixes" },
    ],
  },
  {
    href: "/admin/top-shops", label: "Rankings", sub: "Top Stores and highlights", group: "shops", Icon: Trophy,
    about:
      "This quarter's Top Stores standings and each finished quarter's winners with a reward checklist, plus shops ranked by how often they were seen.",
    tab: "Top Stores",
    also: [{ href: "/admin/shop-highlights", label: "Highlights" }],
  },

  // Community
  {
    href: "/admin/reports", label: "Reports", sub: "Flags and member feedback", group: "community", Icon: Flag,
    about: "Posts, members, community tanks and reviews the community flagged, and what members have written in about.",
    tab: "Posts and members",
    also: [
      { href: "/admin/tank-reports", label: "Tanks" },
      { href: "/admin/reviews", label: "Reviews" },
      { href: "/admin/feedback", label: "Feedback" },
    ],
    queues: [
      { label: "Flagged posts and members", table: "reports", where: [["status", "open"]] },
      { label: "Flagged tanks", table: "tank_reports", where: [["status", "open"]], href: "/admin/tank-reports" },
      { label: "Reported reviews", table: "review_reports", where: [["status", "open"]], href: "/admin/reviews" },
      { label: "Member feedback", table: "feedback", whereIn: ["status", ["new", "in_progress"]], href: "/admin/feedback" },
    ],
  },
  {
    href: "/admin/events", label: "Events", sub: "Community events to approve", group: "community", Icon: CalendarDays,
    about: "Community events waiting for approval before they go public.",
    queues: [{ label: "Events to approve", table: "events", where: [["status", "pending"]] }],
  },
  {
    href: "/admin/notify", label: "Members", sub: "Notify everyone, bubbles", group: "community", Icon: Bell,
    about:
      "Send one Site news notification to every member's bell (and by email to those who get Site news emails), and award or deduct member bubbles by hand.",
    tab: "Notify",
    also: [{ href: "/admin/bubbles", label: "Bubbles" }],
  },

  // Content
  {
    href: "/admin/species", label: "Submissions", sub: "Species, photos, videos, terms", group: "content", Icon: Fish,
    about:
      "What members sent in for the library: suggested species, photos for species pages, breeding clips and glossary terms.",
    tab: "Species",
    also: [
      { href: "/admin/species-photos", label: "Photos" },
      { href: "/admin/species-videos", label: "Videos" },
      { href: "/admin/glossary", label: "Glossary" },
    ],
    queues: [
      { label: "Suggested species", table: "species_suggestions", where: [["status", "pending"]] },
      { label: "Species photos", table: "species_photos", where: [["status", "pending"]], href: "/admin/species-photos" },
      { label: "Breeding videos", table: "species_videos", where: [["status", "pending"]], href: "/admin/species-videos" },
      { label: "Glossary terms", table: "glossary_suggestions", where: [["status", "pending"]], href: "/admin/glossary" },
    ],
  },
  {
    href: "/admin/courses", label: "Courses & guides", sub: "Lessons and breeding guides", group: "content", Icon: GraduationCap,
    about:
      "Lessons, quizzes and drafts still to publish, and breeding guides the AI drafted and fact-checked, waiting for a yes before they go live.",
    tab: "Courses",
    also: [{ href: "/admin/breeding-guides", label: "Breeding guides" }],
    queues: [
      { label: "Unpublished courses", table: "courses", where: [["is_published", false]] },
      {
        label: "Breeding guide drafts", table: "breeding_guides", where: [["is_published", false]], since: "drafted_at",
        href: "/admin/breeding-guides",
      },
    ],
  },

  {
    href: "/admin/clubs", label: "Clubs", sub: "Claimed and added", group: "community", Icon: Users,
    about: "Local clubs people claimed or added: check they're real, undo a wrong one, or change who runs a club.",
    queues: [{ label: "Clubs to check", table: "club_claims", where: [["status", "open"]] }],
  },

  // Email
  {
    href: "/admin/email", label: "Email", sub: "Delivery and campaigns", group: "email", Icon: Mail,
    about: "Queue, delivery and health for everything the site sends, and the email sequences and who is in them.",
    tab: "Delivery",
    also: [{ href: "/admin/campaigns", label: "Campaigns" }],
    queues: [{ label: "Failed emails", table: "email_queue", where: [["status", "failed"]], whereNull: ["cleared_at"] }],
  },

  // Society
  {
    href: `${SOCIETY_CLUB_PATH}/admin`, label: "Society", sub: "Roster, dues, awards", group: "society", Icon: Users,
    about: `Roster, dues, officers, applications and awards for ${SOCIETY_NAME}.`,
    queues: [
      { label: "Society applications", table: "club_members", where: [["status", "pending"]], society: true, since: "joined_at" },
      {
        label: "Award submissions to review", table: "club_award_submissions", where: [["status", "pending"]], society: true,
        href: `${SOCIETY_CLUB_PATH}/awards/review`,
      },
      {
        label: "Spawn logs with the judge or under appeal", table: "spawn_logs", whereIn: ["status", ["awaiting_judge", "appealed"]],
        society: true, since: "submitted_at", href: "/society/judge",
      },
    ],
  },

  // Help
  {
    href: "/admin/help", label: "Admin help", sub: "How every screen works", group: "help", Icon: LifeBuoy,
    about: "How every admin screen works.",
  },
];

/** The menu item a path belongs to (its own page or one of its tabs). */
export function sectionFor(pathname: string): AdminSection | undefined {
  const hit = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
  return ADMIN_SECTIONS.find((s) => hit(s.href, s.exact) || (s.also ?? []).some((a) => hit(a.href)));
}
