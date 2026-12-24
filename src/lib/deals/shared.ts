/** Who an ad sold to: shared by the pages, the pop-up and the server routes. */

export type DealStatus = "pending" | "confirmed" | "not_received" | "not_me" | "cancelled";

export type Deal = {
  id: string;
  listing_id: string | null;
  listing_title: string;
  is_wanted: boolean;
  owner_id: string;
  partner_id: string;
  thread_id: string | null;
  sale_ref: string;
  status: DealStatus;
};

export const DEAL_COLUMNS =
  "id, listing_id, listing_title, is_wanted, owner_id, partner_id, thread_id, sale_ref, status";

/** Statuses that still count as this sale's buyer. The other two mean "pick again". */
export const LIVE_STATUSES: DealStatus[] = ["pending", "confirmed", "not_received"];

/** Someone the seller can pick: a member who messaged them about the ad. */
export type DealCandidate = { id: string; name: string; avatar: string | null };

/** Same sale? Compared as times, since the database and the browser write the same moment differently. */
export function sameSale(a: string, b: string): boolean {
  return new Date(a).getTime() === new Date(b).getTime();
}
