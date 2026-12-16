import { supabaseAdmin } from "@/lib/supabase/admin";

/** A local club's own membership types (Adult, Youth, Family, Lifetime...). */
export type MembershipType = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  period: "year" | "lifetime";
  position: number;
  active: boolean;
  /** Covers a household: the main member can add people to it, up to household_max in all. */
  household: boolean;
  household_max: number;
};

export const MAX_MEMBERSHIP_TYPES = 6;

export async function loadMembershipTypes(clubId: string, includeOff = false): Promise<MembershipType[]> {
  let q = supabaseAdmin
    .from("club_membership_types")
    .select("id, name, description, price_cents, period, position, active, household, household_max")
    .eq("club_id", clubId)
    .order("position")
    .order("created_at");
  if (!includeOff) q = q.eq("active", true);
  const { data } = await q;
  return (data ?? []) as MembershipType[];
}
