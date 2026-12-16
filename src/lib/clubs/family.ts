import { supabaseAdmin } from "@/lib/supabase/admin";

/** Family (household) plans: who is on a main member's plan, and invites still waiting. */

export type FamilyPerson = { id: string; name: string; hasAccount: boolean };
export type FamilyInvite = { id: string; name: string };

export async function loadFamily(primaryMemberId: string): Promise<{ people: FamilyPerson[]; invites: FamilyInvite[] }> {
  const [{ data: rows }, { data: inv }] = await Promise.all([
    supabaseAdmin
      .from("club_members")
      .select("id, user_id, display_name")
      .eq("family_primary_id", primaryMemberId)
      .order("joined_at"),
    supabaseAdmin.from("club_family_invites").select("id, user_id").eq("primary_member_id", primaryMemberId).eq("status", "pending"),
  ]);
  const ids = [...(rows ?? []).map((r) => r.user_id), ...(inv ?? []).map((r) => r.user_id)].filter(Boolean) as string[];
  const { data: people } = ids.length
    ? await supabaseAdmin.from("profiles").select("id, full_name, username").in("id", ids)
    : { data: [] as { id: string; full_name: string | null; username: string | null }[] };
  const nameOf = (uid: string | null, fallback: string | null) => {
    const p = (people ?? []).find((x) => x.id === uid);
    return (p?.full_name || p?.username || fallback || "Family member") as string;
  };
  return {
    people: (rows ?? []).map((r) => ({
      id: r.id as string,
      name: nameOf(r.user_id as string | null, r.display_name as string | null),
      hasAccount: !!r.user_id,
    })),
    invites: (inv ?? []).map((r) => ({ id: r.id as string, name: nameOf(r.user_id as string, null) })),
  };
}

/** Keep everyone on a family plan on the main member's dates and standing. */
export async function syncFamily(primaryMemberId: string) {
  const { data: main } = await supabaseAdmin
    .from("club_members")
    .select("paid_through, status, tier, membership_type_id")
    .eq("id", primaryMemberId)
    .maybeSingle();
  if (!main) return;
  await supabaseAdmin
    .from("club_members")
    .update({
      paid_through: main.paid_through,
      tier: main.tier,
      membership_type_id: main.membership_type_id,
      ...(main.status === "active" ? { status: "active" } : {}),
    })
    .eq("family_primary_id", primaryMemberId);
}
