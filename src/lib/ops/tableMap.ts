import { SOCIETY_SLUG } from "@/lib/config";
import { ADMIN_SECTIONS } from "@/lib/admin/sections";

/** Built from lib/admin/sections.ts, so a new admin queue reaches the agents automatically. */
const MODERATION_QUEUES = [
  '## Moderation queues (what "waiting on Chris" means; the morning session gets live counts)',
  ...ADMIN_SECTIONS.flatMap((s) =>
    (s.queues ?? []).map((q) => {
      const parts = [
        ...(q.where ?? []).map(([c, v]) => `${c} = ${typeof v === "string" ? `'${v}'` : v}`),
        ...(q.whereIn ? [`${q.whereIn[0]} in (${q.whereIn[1].map((v) => `'${v}'`).join(", ")})`] : []),
        ...(q.whereNull ?? []).map((c) => `${c} is null`),
        ...(q.onOrBeforeToday ? [`${q.onOrBeforeToday} <= today (Los Angeles)`] : []),
        ...(q.society ? ["Society club only"] : []),
      ];
      return `- ${q.label}: ${q.table} where ${parts.join(" and ")}. Handled at ${q.href ?? s.href}.`;
    })
  ),
].join("\n");

/**
 * The one-page map of the database the agents read before they query.
 * It's a guide to what the tables mean, not a summary of the data: the
 * agents still query the real rows themselves.
 *
 * Private columns (emails, phones, addresses, payment details, message
 * bodies) are blocked at the database level and aren't listed here.
 */
export const TABLE_MAP = `
# Database map (Postgres, read-only through query_database)

Times are timestamptz in UTC. Chris is in America/Los_Angeles: use
(created_at at time zone 'America/Los_Angeles')::date for "his" day.
If a column you try is private you'll get "permission denied": pick other columns.
Status values below are the common ones; when unsure, check with select status, count(*) from x group by 1.
You can also look up columns: select column_name from information_schema.columns where table_name = 'x'.

## Members
- profiles: one row per member. created_at = sign-up time. username, full_name, last_active_date,
  login_streak, bubble_balance, suspended_at, deleted_at, is_admin. Exclude is_admin and deleted rows from member counts.
- follows (follower_id, following_id, created_at), user_trophies, bubble_events (user_id, delta, reason, created_at).

- member_ages: user_id, birth_year (private: only the member and the server read it; null = answered "18 or older"). Asked once by AgeGate, only of accounts made from Nov 30, 2026 (older accounts are never asked and keep full access). Under 18
  (by birth year) = teen account: Classifieds and Forums read-only, DMs open. Under 13 isn't saved and can't use an account.
  public.is_teen(uid) checks it; a restrictive policy on listings blocks teens from posting ads. The Teen Lounge is
  forum_categories slug 'teens' (teens_only = true): only teens and admins can see or post in it.

## The Society (paid membership, $25/yr: the only live revenue)
- member_prefs: user_id, zip (5 digits), water_type (fresh/salt/both), experience (new/some/expert), answered_at, skipped_at. Optional answers from the "Make Underground Aquarium yours" card at the top of the feed. Private: only the member and admins read it.
- clubs: the Society is the row where slug = '${SOCIETY_SLUG}'. Other rows are local clubs
  (approved, is_public, dues_amount_cents).
- club_members: club_id, user_id, status (for example 'active' or 'pending'), tier, honorary,
  joined_at, paid_through (dues good until), member_number, role, officer_title.
  Society members = club_members joined to the Society club id.
- clubs.features (jsonb): beta = club is in the hidden test of the new club page (/c/slug with a feed),
  test = a pretend club (slug 'test-aquarium-club'), post_approval, officers_post_only. clubs.verified_at = Verified badge date.
- club_posts: a club's feed (club_id, author_id, body, photos jsonb, visibility 'public'/'members',
  status 'published'/'pending' (waiting for a club officer)/'hidden', pinned_at, like_count, comment_count, created_at).
  club_post_comments (post_id, club_id, author_id, body, hidden_at), club_post_likes (post_id, user_id).
  Server only. Reports on them are in reports with target_type 'club_post'. Ignore the test club in counts.
- club_boards: a local club's own leaderboards (club_id, title, score_label, show_on 'home'/'about'/'members'/'hidden',
  sort_by 'score'/'manual', position). club_board_entries (board_id, club_id, user_id or typed name, score number,
  score_text, note, position). Officers type these in; we don't score anything. The Society's awards are separate.
- club_checkin_sessions: a meeting's check-in (club_id, event_id, started_by, secret = server only, rough anchor_lat/lng,
  opened_at, closes_at, closed_at). club_checkins (session_id, club_id, user_id, near (old, unused), via = 'screen' for the
  live code or 'poster' for the printed check-in poster, created_at) = attendance. 10 members with week-old accounts
  checking in by 'screen' at one meeting sets clubs.verified_at with verified_via 'checkins' (posters don't count);
  clubs with payouts_enabled also show Verified. Members' locations are never stored.
- known_clubs: our list of 340 US aquarium clubs (slug, name, city, region = state code, country, focus, listed =
  false if it may have closed, hidden, claimed_club_id/claimed_by/claimed_at). Pages at /clubs/<state>/<slug>
  ("Unclaimed" with a Claim button). Claiming makes a real club page. Directory is admin-only until
  CLUB_DIRECTORY_PUBLIC in src/lib/clubs/flags.ts is turned on. Checked meeting details are in src/lib/clubs/facts.ts,
  not the table; they expire a year after their checked date. known_club_watchers (known_club_id, user_id, created_at):
  people who tapped "Notify me when they join" on an unclaimed club; they get a club_joined notification when it's
  claimed, then the rows are deleted. A high count is a good reason to reach out to that club.
- club_claims: every club someone claimed or added (club_id, known_club_id, user_id, kind claim/new, role_text, status
  open = waiting for Chris at /admin/clubs, ok, undone). Undone clubs keep their rows with clubs.features.paused = true
  and a slug ending -closed-xxxxxx; leave them out of counts.
- auctions: a club's online auction (club_id, slug, title, status 'draft'/'live'/'ended'/'cancelled', starts_at, ends_at,
  bid_increment_cents, extend_seconds, cards_enabled, platform_fee_bps = our fee saved per auction). auction_lots (public:
  lot_number, title, species_id, seller_id, starting/current_bid_cents, bid_count, ends_at, status 'open'/'sold'/'unsold'/
  'withdrawn'). Server only: auction_lot_leaders (who is winning + hidden max), auction_bids (every bid), auction_results
  (winner_id, price_cents, paid_status 'unpaid'/'paid_card'/'paid_at_club'/'void'). Bids go only through the database
  function place_auction_bid; the cron /api/cron/auction-close runs close_ended_auction_lots every minute.
  Online auctions are card only: clubs.stripe_standard_account_id (the club's own Stripe, Standard) and clubs.cards_ready
  must be set to make one. Winners pay on the auction page (direct charge to the club, our 8% as Stripe's application
  fee); auction_results.pay_by = 48 hours after close, then the cron voids it. checkout_session_id = the paying checkout.
  Club dues: the Society still uses the older clubs.stripe_account_id (Express). Local test-build clubs collect dues on their
  own stripe_standard_account_id (direct charge, no fee); recorded in dues_payments the same way (src/lib/clubs/dues.ts).
- club_membership_types: a local club's own memberships (club_id, name, description, price_cents, period 'year'/'lifetime',
  position, active). club_members.membership_type_id = the member's type. Paid on the club's own Stripe (dues checkout).
- Family plans (local clubs): club_membership_types.household + household_max. People on a plan are club_members rows with
  family_primary_id = the main member's row (name-only rows have no user_id). club_family_invites (primary_member_id,
  user_id, status pending/accepted/declined/cancelled) = someone with an account who must accept first.
- Joining a local club: /api/clubs/join adds a club_members row (status active, or pending when clubs.features.join_approval).
  Club pages go public with CLUB_PAGES_PUBLIC in src/lib/clubs/site.ts (false = admins, members and the test club only).
- club_terms_acceptances: proof a club agreed to the Club Auction Terms (/terms/club-auctions) before connecting
  Stripe (club_id, user_id, terms 'club_auctions', version, fee_bps, accepted_at). New version = new row needed.
- dues_payments: dues paid (amount and dates; check columns), dues_reminders.
- spawn_logs (status, species_name, decided_at), society_certificates (kind, status; course certificates: one per user per course_id, name confirmed by the member and locked once issued), club_award_submissions.

## Classifieds marketplace (free, local pickup)
- listings: title, category, status ('active' is live; check the others), price_cents, is_free, is_wanted,
  region_slug, state_code, views, created_at, expires_at, user_id.
- listing_contacts: sellers' private email and phone, one row per listing (listing_id). Private: owner and server
  only. Never copy these values anywhere public. listings.contact_email/contact_phone are always blank now.
- listing_alerts (members' saved "tell me when someone near me lists ___": user_id, query, category, place_label,
  radius_miles, include_wanted, active, last_hit_at), listing_alert_hits (alert_id, listing_id: ads each alert told
  about), listing_wanted_matches (wanted_id, listing_id: Wanted posts matched with ads). Matched every 10 minutes by
  /api/cron/listing-alerts.
- listing_threads (listing_id, buyer_id, seller_id, last_message_at, buyer/seller_last_read_at, buyer/seller_archived_at:
  each side can archive; it un-archives itself when a newer message arrives), listing_messages (thread_id, sender_id,
  created_at, images = chat photos in listing-images/<sender>/msg-*.jpg; bodies are private). market_regions, listing_region_counts.
- certificate_print_orders (user_id, certificate_id, recipient_name, edition printed $20 / framed $50, status pending ->
  paid -> shipped, or refunded; stripe_session_id, stripe_payment_intent, shipping address, tracking): printed
  Foundations Mastery certificates. "paid" is waiting on Chris to print and ship (/admin/certificate-orders).
- listing_saves (user_id, listing_id, price_cents = price last told about, sold_notified): ads members saved with the
  heart. Price drops and sales are announced by /api/cron/nudges (src/lib/nudges.ts).
- listing_deals (listing_id, listing_title, is_wanted, owner_id = who posted the ad, partner_id = who they picked, status
  'pending' = waiting for the other member to answer, 'confirmed', 'not_received' = buyer says it hasn't arrived,
  'not_me', 'cancelled'; sale_ref = the ad's bumped_at, so each sale is its own row): who an ad sold to. Private to the
  two members. Several 'not_received' against one owner_id is worth telling Chris about.
- deal_reviews (deal_id, reviewer_id, subject_id = who it's about, reviewer_role, rating, body, visible_at = hidden until
  then, status 'live'/'removed'): members reviewing each other after a deal. Never repeat one that isn't visible yet.
  Reports on them are in review_reports with source 'member' (shop reviews are source 'shop').
- orders/products: the retired paid marketplace (a few legacy orders).

## Local fish stores (best traffic on the site)
- fish_stores: name, slug, city, state, status ('pending' = suggested by a member, waiting for approval), claimed_by,
  updated_at, wholesale_stage / wholesale_at (wholesale-only businesses, kept off the directory).
- store_claims (status 'pending' = an owner claiming a shop), store_edit_suggestions (status 'open' = a shop fix waiting),
  store_reviews (rating, created_at), store_ratings, store_posts (owner posts), store_favorites, store_photos,
  review_responses, store_special_hours.
- review_reports (review_id, store_id, reporter_id, reason, details, status 'open' = a reported shop review waiting on
  Chris at /admin/reviews, then 'removed' or 'kept'). Owners can't review their own shop (database trigger).
- review_removals (review_id, store_id, reviewer_id, rating, body, reason, message sent from the official account,
  removed_by, restored_at): private record of every review taken down, and how to put one back.

## Community
- forum_threads: title, slug, category_id, author_id, reply_count, last_activity_at, created_at, hidden_at, is_seeded
  (seeded = starter threads, exclude from activity). forum_posts: thread_id, author_id, is_op, created_at, hidden_at.
  forum_categories (slug, name).
- feed_posts (user_id, created_at, link = attached link preview jsonb), community_feed (feed_type, title, href, like_count, comment_count, created_at).
- tanks (public community tanks: name, is_public, score, updated_at), tank_comments, tank_votes.
- events: title, status ('pending' = waiting for approval), starts_at, city, state. event_rsvps.

${MODERATION_QUEUES}

## Learning
- courses (slug, title, level, is_published, members_only), course_completions (user_id, course_id, completed_at),
  course_section_progress, course_exam_attempts (score, passed, created_at).

## Species guide and content
- species (common_name, slug, water_type, care_level), species_photos, species_videos,
  species_photo_checks (AI check of each member species photo; photo_id, status checking/done/failed, review jsonb = verdict,
  confidence, advice, why; error, attempts, notified_at = when the admins were told; private),
  species_suggestions (member species requests; status, ai_review = the AI check's verdict with steps = what the checker did and chris_decision = what Chris chose, ai_reviewed_at),
  glossary_terms, public_breeding_guides (members' approved spawn reports),
  breeding_guides (written breeding guide per Society point-list species; slug, award_species_id -> club_award_species,
  species_slug, glossary_slug, seo_title, summary, facts, sections, faq, is_published). Guides for species not on the
  list have award_species_id null. AI drafts for new species sit with is_published false (review_notes, drafted_at,
  draft_cost_cents) until Chris approves them on /admin/breeding-guides; varieties show their parent's guide.
- Text in species, breeding_guides, glossary_terms and course_sections can hold live numbers like {{temp}}, {{neon-tetra.ph}}
  or {{fact.nitrate_ok}}; the site fills them from the species rows and src/lib/data/facts.ts. Varieties (entry_type
  variety/form) take their water ranges and behavior from parent_slug automatically.
- species_crosses (species_a, species_b, outcome 'fertile'/'sterile'/'rare', result_slug = the hybrid it makes, note):
  fact-checked pairs of species that crossbreed; shown on species pages, guides, the Tank Builder and /breeding/crossbreeding.
- club_award_species.species_slug links a Society point-list entry to its species page; its scientific_name follows the
  species page.

## CRM (Admin > CRM, Chris's contacts)
- crm_shops (view: one row per listed shop; stage new, no_email, contacted, talking, claim_waiting, joined, not_interested)
  and crm_clubs (view: one row per club; stage to_check, ready, contacted, talking, setting_up, running, closed,
  not_interested). Stages are worked out from the site plus what Chris typed.
- crm_records (follow_up_on, follow_up_note, stage, club_status) and crm_log (type note/call/email/change, created_at).
  Contact names, emails, phones and note text are private: count them, never quote them.

## Email
- email_queue: kind, status ('queued', 'sent', 'failed'), bulk, attempts, fail_reason, created_at, sent_at, cleared_at (set = skipped on purpose or cleared by Chris; only failed rows with cleared_at empty need attention)
  (addresses and contents are private).
- email_campaigns (key, name, active), email_campaign_steps, email_campaign_enrollments (store_id, status, sent_count,
  next_send_at, stop_reason, cycle).
- email_settings: paused, bulk_paused, daily_bulk_cap.

## Renewals (Admin > Dashboard > Renewals)
- renewals: everything that expires (domains, the DMCA agent, subscriptions, licenses). name, kind, provider,
  expires_on (date, null = unknown), renew_months, auto_renew, cost_cents, remind_days, remind_on (= expires_on -
  remind_days; it shows on the Dashboard from that day). Flag anything expiring within 14 days, anything already
  expired, and rows with no expires_on.

## Notification emails
- profiles.email_off (categories a member doesn't want emailed), profiles.email_digest ('bundled' max hourly, 'daily', 'off'),
  profiles.last_digest_at. notifications.emailed_at is set once a notice was emailed or skipped. The job is
  /api/cron/notification-emails (src/lib/notificationEmail.ts), every 15 minutes.
- Phone pushes: push_devices (user_id, token, platform, time_zone, badges = app build can show the icon number). notifications.pushed_at = pushed;
  notifications.push_after = held for quiet hours (9pm to 8am on the phone) and sent then. New messages push directly.
- Nudges (/api/cron/nudges, hourly): reply_nudge (unanswered 24h), event_reminder (day before), saved_ad (price drop or
  sold), water_reminder (profiles.water_reminder_days 7 or 14, water_reminder_last_at), comeback (14+ days away,
  profiles.comeback_nudged_at, uses profiles.last_active_date), top_shop (badge earned at quarter lock, or close to a
  tier mid-quarter).

## Site safety
- rate_limits (key = "<action>:<member id or address>", window_start, hits): short-lived counters behind the limits on
  repeated attempts (src/lib/rateLimit.ts). Rows clear themselves after a day. Many hits for one key means a script or spammer.

## The AI team itself
- ops_findings (your tickets: worker_key, kind, risk, status, title, suggested_action, created_at; proposal is what
  Chris's Yes does, chris_reply is his "Something else" note to act on), ops_runs (past runs, cost_cents),
  ops_memory, ops_workers.
`.trim();

/** Where things are handled, so a finding can link straight to the right page. Built from lib/admin/sections.ts. */
export const ADMIN_LINKS = [
  "Admin pages to link findings to (paths on https://www.undergroundaquarium.com):",
  ...ADMIN_SECTIONS.filter((s) => s.href !== "/admin").flatMap((s) => [
    `${s.href} (${s.label}: ${s.about})`,
    ...(s.also ?? []).map((a) => `${a.href} (${s.label}, ${a.label} tab)`),
  ]),
  "Public pages: /forums/..., /fish/<slug>, /aquarium-stores and /stores/<slug>, /marketplace/<state>/<region>, /listing/<slug>.",
].join("\n");
