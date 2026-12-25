import { Home, Mail, Store, Fish, Users, UsersRound, Wrench } from "lucide-react";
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

export type AdminSection = {
  href: string;
  label: string;
  /** Short line under the menu label. */
  sub: string;
  /** One sentence for the dashboard and the AI team. */
  about: string;
  Icon: LucideIcon;
  exact?: boolean;
  /**
   * Other admin pages this menu item covers, shown as tabs on the page. Give one `under` when it's
   * reached from another tab instead: that tab stays lit, and the page shows in a smaller row
   * beneath the tabs. Use it to keep the top row to a few items.
   */
  also?: Tab[];
  /** Tab label for this page when it has `also` tabs. */
  tab?: string;
  /** What this page is called in the smaller row, when others sit under it. */
  row?: string;
  queues?: Queue[];
};

/**
 * Seven menu items, organized around who or what you're working on. Shops and Clubs open on their
 * contact list (the CRM). Everything else is a tab under the item it belongs to.
 */
export const ADMIN_SECTIONS: AdminSection[] = [
  {
    href: "/admin", label: "Home", sub: "What needs you today", Icon: Home, exact: true,
    about: "Everything waiting on Chris, today's follow-ups, the main numbers and the AI team's latest brief.",
  },
  {
    href: "/admin/crm", label: "Shops", sub: "Contacts and claims", Icon: Store,
    about:
      "Every shop as a contact, with its claims, fixes, numbers, notes, calls, follow-ups and one-to-one emails on its own page, plus shops members suggested, every shop in the directory, stats, wholesale-only businesses, the quarter's Top Stores, highlights and how shops are doing.",
    tab: "Contacts",
    also: [
      { href: "/admin/pending-shops", label: "Suggested", under: "/admin/crm" },
      { href: "/admin/stores", label: "All claims", under: "/admin/crm" },
      { href: "/admin/store-fixes", label: "All fixes", under: "/admin/crm" },
      { href: "/admin/shops", label: "Directory and archive", under: "/admin/crm" },
      { href: "/admin/shop-stats", label: "Stats", row: "Overview" },
      { href: "/admin/top-shops", label: "Top Stores", under: "/admin/shop-stats" },
      { href: "/admin/shop-highlights", label: "Highlights", under: "/admin/shop-stats" },
      { href: "/admin/wholesale", label: "Wholesale" },
    ],
    queues: [
      { label: "Shop follow-ups", table: "crm_records", where: [["kind", "shop"]], onOrBeforeToday: "follow_up_on", since: "follow_up_on", href: "/admin/crm?due=1" },
      { label: "Suggested shops", table: "fish_stores", where: [["status", "pending"]], href: "/admin/pending-shops" },
      { label: "Store claims", table: "store_claims", where: [["status", "pending"]], href: "/admin/crm?needs=1" },
      { label: "Shop fixes", table: "store_edit_suggestions", where: [["status", "open"]], href: "/admin/crm?needs=1" },
    ],
  },
  {
    href: "/admin/crm/clubs", label: "Clubs", sub: "Contacts, Society", Icon: Users,
    about: `Every local club as a contact, with who claimed or added it on its own page (check, undo, change owner), and the roster, dues, applications and awards for ${SOCIETY_NAME}.`,
    tab: "Contacts",
    also: [
      { href: "/admin/clubs", label: "All claims", under: "/admin/crm/clubs" },
      { href: `${SOCIETY_CLUB_PATH}/admin`, label: "The Society" },
    ],
    queues: [
      { label: "Club follow-ups", table: "crm_records", where: [["kind", "club"]], onOrBeforeToday: "follow_up_on", since: "follow_up_on", href: "/admin/crm/clubs?due=1" },
      { label: "Clubs to check", table: "club_claims", where: [["status", "open"]], href: "/admin/crm/clubs?needs=1" },
      { label: "Society applications", table: "club_members", where: [["status", "pending"]], society: true, since: "joined_at", href: `${SOCIETY_CLUB_PATH}/admin` },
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
  {
    href: "/admin/site-stats", label: "Members", sub: "People and reports", Icon: UsersRound,
    about:
      "Everyone with an account (search by name or email, who's joining), bubbles by hand, one Reports list for posts, ads, members, tanks and reviews people flagged, what members wrote in about, and printed certificate orders to ship.",
    tab: "Members",
    row: "Everyone",
    also: [
      { href: "/admin/bubbles", label: "Give bubbles", under: "/admin/site-stats" },
      { href: "/admin/reports", label: "Reports", row: "All reports" },
      { href: "/admin/tank-reports", label: "Tanks", under: "/admin/reports" },
      { href: "/admin/reviews", label: "Every review", under: "/admin/reports" },
      { href: "/admin/feedback", label: "Feedback" },
      { href: "/admin/certificate-orders", label: "Certificate orders" },
    ],
    queues: [
      { label: "Flagged posts and members", table: "reports", where: [["status", "open"]], href: "/admin/reports" },
      { label: "Flagged tanks", table: "tank_reports", where: [["status", "open"]], href: "/admin/tank-reports" },
      { label: "Reported reviews", table: "review_reports", where: [["status", "open"]], href: "/admin/reviews" },
      { label: "Member feedback", table: "feedback", whereIn: ["status", ["new", "in_progress"]], href: "/admin/feedback" },
      { label: "Certificates to ship", table: "certificate_print_orders", where: [["status", "paid"]], since: "paid_at", href: "/admin/certificate-orders" },
    ],
  },
  {
    href: "/admin/to-review", label: "Content", sub: "Things to review", Icon: Fish,
    about:
      "What members sent in, in one list to work down (events, species requests, photos, breeding clips, glossary terms), plus lessons and quizzes, and breeding guides the AI drafted that wait for a yes.",
    tab: "To review",
    row: "Everything",
    also: [
      { href: "/admin/events", label: "Events", under: "/admin/to-review" },
      { href: "/admin/species", label: "Species", under: "/admin/to-review" },
      { href: "/admin/species-photos", label: "Photos", under: "/admin/to-review" },
      { href: "/admin/species-videos", label: "Videos", under: "/admin/to-review" },
      { href: "/admin/glossary", label: "Glossary", under: "/admin/to-review" },
      { href: "/admin/courses", label: "Courses" },
      { href: "/admin/breeding-guides", label: "Breeding guides" },
    ],
    queues: [
      { label: "Events to approve", table: "events", where: [["status", "pending"]], href: "/admin/events" },
      { label: "Suggested species", table: "species_suggestions", where: [["status", "pending"]], href: "/admin/species" },
      { label: "Species photos", table: "species_photos", where: [["status", "pending"]], href: "/admin/species-photos" },
      { label: "Breeding videos", table: "species_videos", where: [["status", "pending"]], href: "/admin/species-videos" },
      { label: "Glossary terms", table: "glossary_suggestions", where: [["status", "pending"]], href: "/admin/glossary" },
      { label: "Unpublished courses", table: "courses", where: [["is_published", false]], href: "/admin/courses" },
      {
        label: "Breeding guide drafts", table: "breeding_guides", where: [["is_published", false]], since: "drafted_at",
        href: "/admin/breeding-guides",
      },
    ],
  },
  {
    href: "/admin/email", label: "Messages", sub: "Email and notices", Icon: Mail,
    about: "Queue, delivery and health for every email the site sends, the email sequences and who is in them, and one Site news notice to every member's bell.",
    tab: "Email",
    also: [
      { href: "/admin/campaigns", label: "Campaigns" },
      { href: "/admin/notify", label: "Notify everyone" },
    ],
    queues: [{ label: "Failed emails", table: "email_queue", where: [["status", "failed"]], whereNull: ["cleared_at"] }],
  },
  {
    href: "/admin/ops", label: "Tools", sub: "AI team, renewals, help", Icon: Wrench,
    about: "The AI team's findings to approve, everything that expires (domains, the DMCA agent, subscriptions), and how every admin screen works.",
    tab: "AI team",
    also: [
      { href: "/admin/renewals", label: "Renewals" },
      { href: "/admin/help", label: "Help" },
    ],
    queues: [
      { label: "AI team findings", table: "ops_findings", whereIn: ["status", ["new", "open"]] },
      { label: "Renewals coming up", table: "renewals", onOrBeforeToday: "remind_on", since: "remind_on", href: "/admin/renewals" },
    ],
  },
];

type Tab = { href: string; label: string; under?: string; row?: string };
/** Every page a menu item covers: its own, then the rest. */
const pagesOf = (s: AdminSection): Tab[] => [{ href: s.href, label: s.tab ?? s.label, row: s.row }, ...(s.also ?? [])];
/** The ones that get a tab. */
export const tabsOf = (s: AdminSection) => pagesOf(s).filter((t) => !t.under);
/** A tab's own page and the ones that sit under it, for the smaller row. Empty when nothing does. */
export function rowUnder(s: AdminSection, tab: string) {
  const under = pagesOf(s).filter((t) => t.under === tab);
  return under.length ? [...pagesOf(s).filter((t) => t.href === tab), ...under] : [];
}

/**
 * The menu item and tab a path belongs to. The longest match wins, because the club contacts
 * (/admin/crm/clubs) sit under the shop contacts' address (/admin/crm).
 */
export function placeFor(pathname: string): { section: AdminSection; page: string; tab: string } | undefined {
  return ADMIN_SECTIONS.flatMap((section) => pagesOf(section).map((t) => ({ section, page: t.href, tab: t.under ?? t.href })))
    .filter(({ section, page }) => pathname === page || (!(section.exact && page === section.href) && pathname.startsWith(page + "/")))
    .sort((a, b) => b.page.length - a.page.length)[0];
}
