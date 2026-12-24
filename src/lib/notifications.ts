/**
 * Shared bits for the notification bell and the notifications page: what a
 * notification looks like, how each kind is shown, and how lists are grouped.
 */

export type Notification = {
  id: string;
  type: string | null;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  created_at: string;
  /** Extra detail some notices carry, e.g. a shop's photo and numbers. */
  data?: Record<string, unknown> | null;
};

/**
 * Everything on the row. Naming columns one by one meant a single missing
 * column (e.g. data, before its migration ran) failed the whole list and
 * the bell showed a count with nothing under it.
 */
export const NOTIFICATION_COLUMNS = "*";

export type Tone = "sky" | "amber" | "cyan" | "emerald" | "gold" | "coral" | "violet";
export type IconKey = "forum" | "trophy" | "bubbles" | "message" | "store" | "review" | "society" | "sale" | "event" | "heart" | "comment" | "bell";

type KindMeta = { icon: IconKey; tone: Tone; category: CategoryKey; label: string; mutable?: boolean };

export type CategoryKey = "feed" | "forums" | "trophies" | "society" | "shops" | "marketplace" | "other";

/** Filter chips on the notifications page. */
export const CATEGORIES: { key: CategoryKey; label: string }[] = [
  { key: "feed", label: "Feed" },
  { key: "forums", label: "Forums" },
  { key: "trophies", label: "Trophies" },
  { key: "society", label: "Society" },
  { key: "shops", label: "Shops" },
  { key: "marketplace", label: "Marketplace" },
];

const KINDS: Record<string, KindMeta> = {
  forum: { icon: "forum", tone: "sky", category: "forums", label: "forum replies", mutable: true },
  trophy: { icon: "trophy", tone: "amber", category: "trophies", label: "trophies", mutable: true },
  bubbles: { icon: "bubbles", tone: "cyan", category: "trophies", label: "bubbles", mutable: true },
  message: { icon: "message", tone: "violet", category: "marketplace", label: "messages" },
  sale: { icon: "sale", tone: "emerald", category: "marketplace", label: "sales" },
  listing_alert: { icon: "bell", tone: "emerald", category: "marketplace", label: "classified alerts", mutable: true },
  wanted_match: { icon: "sale", tone: "sky", category: "marketplace", label: "Wanted matches", mutable: true },
  express: { icon: "sale", tone: "emerald", category: "marketplace", label: "payouts" },
  account_onboarding: { icon: "sale", tone: "emerald", category: "marketplace", label: "seller account" },
  store_post: { icon: "store", tone: "emerald", category: "shops", label: "shop updates", mutable: true },
  ad_checkin: { icon: "sale", tone: "sky", category: "marketplace", label: "still-available check-ins", mutable: true },
  weekly_local: { icon: "bell", tone: "emerald", category: "marketplace", label: "weekly near-you notes", mutable: true },
  review: { icon: "review", tone: "amber", category: "shops", label: "shop reviews", mutable: true },
  review_response: { icon: "review", tone: "amber", category: "shops", label: "review replies", mutable: true },
  event: { icon: "event", tone: "coral", category: "other", label: "events" },
  species_request: { icon: "trophy", tone: "emerald", category: "trophies", label: "species requests" },
  species_photo: { icon: "trophy", tone: "emerald", category: "trophies", label: "species photos" },
  shop_review: { icon: "review", tone: "amber", category: "shops", label: "your shop's reviews", mutable: true },
  shop_fix: { icon: "store", tone: "coral", category: "shops", label: "listing fix reports", mutable: true },
  shop_milestone: { icon: "trophy", tone: "gold", category: "shops", label: "shop milestones", mutable: true },
  shop_weekly: { icon: "store", tone: "sky", category: "shops", label: "weekly shop reports", mutable: true },
  species_video: { icon: "trophy", tone: "emerald", category: "trophies", label: "breeding videos" },
  site: { icon: "bell", tone: "sky", category: "other", label: "site news" },
  feed_like: { icon: "heart", tone: "coral", category: "feed", label: "likes", mutable: true },
  feed_comment: { icon: "comment", tone: "sky", category: "feed", label: "comments", mutable: true },
  feed_reply: { icon: "comment", tone: "sky", category: "feed", label: "comment replies", mutable: true },
  feed_comment_like: { icon: "heart", tone: "coral", category: "feed", label: "comment likes", mutable: true },
  store_suggestion: { icon: "store", tone: "emerald", category: "shops", label: "shop suggestions" },
  report: { icon: "bell", tone: "sky", category: "other", label: "report updates" },
  moderation: { icon: "bell", tone: "coral", category: "other", label: "account notices" },
  mention: { icon: "comment", tone: "violet", category: "feed", label: "mentions", mutable: true },
  reply_nudge: { icon: "message", tone: "violet", category: "marketplace", label: "reply reminders", mutable: true },
  deal: { icon: "sale", tone: "emerald", category: "marketplace", label: "deal updates", mutable: true },
  saved_ad: { icon: "heart", tone: "emerald", category: "marketplace", label: "saved ad updates", mutable: true },
  event_reminder: { icon: "event", tone: "coral", category: "other", label: "event reminders", mutable: true },
  water_reminder: { icon: "bell", tone: "cyan", category: "other", label: "water test reminders", mutable: true },
  comeback: { icon: "bell", tone: "emerald", category: "marketplace", label: "while-you-were-away notes", mutable: true },
  top_shop: { icon: "trophy", tone: "gold", category: "shops", label: "Top Stores notices", mutable: true },
  auction_outbid: { icon: "trophy", tone: "coral", category: "other", label: "outbid alerts", mutable: true },
  auction_won: { icon: "trophy", tone: "gold", category: "other", label: "auction wins", mutable: true },
  auction_sold: { icon: "trophy", tone: "emerald", category: "other", label: "lots you sold", mutable: true },
  club_post: { icon: "society", tone: "emerald", category: "other", label: "club posts", mutable: true },
  club_post_comment: { icon: "comment", tone: "sky", category: "other", label: "comments on your club posts", mutable: true },
  club_owner: { icon: "society", tone: "emerald", category: "other", label: "clubs you run" },
  club_joined: { icon: "society", tone: "emerald", category: "other", label: "clubs you asked about joining", mutable: true },
};

export function kindOf(type: string | null | undefined): KindMeta {
  const t = type ?? "";
  if (KINDS[t]) return KINDS[t];
  if (t.startsWith("club_")) return { icon: "society", tone: "gold", category: "society", label: "Society notices", mutable: true };
  return { icon: "bell", tone: "sky", category: "other", label: "these" };
}

export function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  const w = Math.floor(d / 7);
  if (w < 5) return `${w}w`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Today / Yesterday / This week / Earlier, keeping the list's order. */
export function groupByDay(items: Notification[]): { label: string; items: Notification[] }[] {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const t0 = startOfToday.getTime();
  const day = 86_400_000;
  const buckets: { label: string; test: (t: number) => boolean }[] = [
    { label: "Today", test: (t) => t >= t0 },
    { label: "Yesterday", test: (t) => t >= t0 - day },
    { label: "This week", test: (t) => t >= t0 - 6 * day },
    { label: "Earlier", test: () => true },
  ];
  const out = buckets.map((b) => ({ label: b.label, items: [] as Notification[] }));
  for (const n of items) {
    const t = new Date(n.created_at).getTime();
    const i = buckets.findIndex((b) => b.test(t));
    out[i].items.push(n);
  }
  return out.filter((g) => g.items.length > 0);
}
