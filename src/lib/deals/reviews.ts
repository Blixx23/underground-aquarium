import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabasePublic } from "@/lib/supabase/public";
import type { DealStatus, ReviewState } from "./shared";

const DAY = 86_400_000;
/** "I haven't received it" can be reviewed after this long, so nobody dodges a review by never delivering. */
const NOT_RECEIVED_WAIT_DAYS = 14;
/** After this the deal is old news. */
const REVIEW_WINDOW_DAYS = 90;

export type ReviewableDeal = { id: string; status: DealStatus; created_at: string; confirmed_at: string | null };

const shortDate = (t: number | string) =>
  new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" });

/** Whether this member can review the other person on a deal, and what they've already done. Null when there's nothing to show. */
export async function reviewState(deal: ReviewableDeal, userId: string): Promise<ReviewState | null> {
  const { data, error } = await supabaseAdmin
    .from("deal_reviews")
    .select("reviewer_id, rating, visible_at, status")
    .eq("deal_id", deal.id);
  if (error) return null;
  const rows = (data ?? []) as { reviewer_id: string | null; rating: number; visible_at: string; status: string }[];
  const now = Date.now();
  const mine = rows.find((r) => r.reviewer_id === userId);
  if (mine) {
    if (mine.status !== "live") return null;
    return { kind: "done", rating: mine.rating, showing: new Date(mine.visible_at).getTime() <= now, on: shortDate(mine.visible_at) };
  }
  const theirs = rows.find((r) => r.reviewer_id !== userId);
  if (theirs && new Date(theirs.visible_at).getTime() <= now) return { kind: "closed" };

  let opens: number;
  if (deal.status === "confirmed") opens = new Date(deal.confirmed_at ?? deal.created_at).getTime();
  else if (deal.status === "not_received") opens = new Date(deal.created_at).getTime() + NOT_RECEIVED_WAIT_DAYS * DAY;
  else return null;
  if (now < opens) return { kind: "later", on: shortDate(opens) };
  if (now > opens + REVIEW_WINDOW_DAYS * DAY) return null;
  return { kind: "open", theyReviewed: Boolean(theirs) };
}

export type Rating = { average: number; reviews: number };

/** Star averages from finished deals. Members without reviews aren't in the map. A failed lookup just shows no stars. */
export async function memberRatings(userIds: string[]): Promise<Map<string, Rating>> {
  const { data } = await supabasePublic.rpc("member_ratings", { p_users: userIds });
  return new Map(
    ((data ?? []) as { user_id: string; average: number | string; reviews: number | string }[]).map((r) => [
      r.user_id,
      { average: Number(r.average), reviews: Number(r.reviews) },
    ])
  );
}
