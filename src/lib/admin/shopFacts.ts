import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** What shoppers can flag on a shop's page, in the words the admin sees. */
export const FIX_KIND: Record<string, string> = {
  hours: "Hours",
  closed: "Closed for good",
  moved: "Moved",
  phone: "Phone",
  website: "Website",
  name: "Name",
  other: "Other",
};

export type FixRow = { id: string; kind: string; body: string; status: string; created_at: string; resolved_at: string | null; by: string | null };

/** Every fix sent in for one shop, newest first, with who sent it. */
export async function fixesFor(storeId: string): Promise<FixRow[]> {
  const { data } = await supabaseAdmin
    .from("store_edit_suggestions")
    .select("id, kind, body, status, created_at, resolved_at, user_id")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(50);
  const rows = data ?? [];
  const ids = [...new Set(rows.map((r) => r.user_id as string | null).filter((x): x is string => !!x))];
  const { data: people } = ids.length ? await supabaseAdmin.from("profiles").select("id, username").in("id", ids) : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id as string, p.username as string | null]));
  return rows.map((r) => ({
    id: r.id as string, kind: r.kind as string, body: r.body as string, status: r.status as string,
    created_at: r.created_at as string, resolved_at: (r.resolved_at as string | null) ?? null, by: name.get(r.user_id as string) ?? null,
  }));
}

export type Owner = { username: string | null; name: string; email: string | null };

/** Who runs a shop, with their sign-in email. Admin screens only. */
export async function shopOwner(userId: string): Promise<Owner> {
  const [{ data: p }, { data: u }] = await Promise.all([
    supabaseAdmin.from("profiles").select("username, full_name").eq("id", userId).maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(userId),
  ]);
  return { username: (p?.username as string | null) ?? null, name: ((p?.full_name || p?.username) as string | null) ?? "Owner", email: u?.user?.email ?? null };
}

/**
 * What's waiting on Chris, per contact: how many claims and fixes each shop has, or claims to check
 * for each club. The contact lists use it for the "Needs you" filter and the labels on each row.
 */
export async function needsYou(kind: "shop" | "club"): Promise<Map<string, { claims: number; fixes: number }>> {
  const out = new Map<string, { claims: number; fixes: number }>();
  const add = (id: unknown, k: "claims" | "fixes") => {
    if (typeof id !== "string") return;
    const n = out.get(id) ?? { claims: 0, fixes: 0 };
    n[k] += 1;
    out.set(id, n);
  };
  if (kind === "club") {
    const { data } = await supabaseAdmin.from("club_claims").select("known_club_id").eq("status", "open").limit(200);
    for (const r of data ?? []) add(r.known_club_id, "claims");
    return out;
  }
  const [{ data: claims }, { data: fixes }] = await Promise.all([
    supabaseAdmin.from("store_claims").select("store_id").eq("status", "pending").limit(200),
    supabaseAdmin.from("store_edit_suggestions").select("store_id").eq("status", "open").limit(200),
  ]);
  for (const r of claims ?? []) add(r.store_id, "claims");
  for (const r of fixes ?? []) add(r.store_id, "fixes");
  return out;
}
