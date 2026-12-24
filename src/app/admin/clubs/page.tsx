import type { Metadata } from "next";
import { supabaseAdmin } from "@/lib/supabase/admin";
import ClubClaims, { type ClaimRow } from "./ClubClaims";

export const metadata: Metadata = { title: "Admin · Clubs" };
export const dynamic = "force-dynamic";

/** Clubs people claimed or added. The admin layout already checks is_admin. */
export default async function AdminClubsPage() {
  const { data, error } = await supabaseAdmin
    .from("club_claims")
    .select("id, club_id, user_id, kind, role_text, club_name, status, created_at")
    .order("created_at", { ascending: false })
    .limit(300);
  const claims = data ?? [];
  const clubIds = [...new Set(claims.map((c) => c.club_id as string | null).filter((x): x is string => !!x))];
  const [{ data: clubs }, { data: members }, { data: posts }] = clubIds.length
    ? await Promise.all([
        supabaseAdmin.from("clubs").select("id, slug, city, state, verified_at, cards_ready").in("id", clubIds),
        supabaseAdmin.from("club_members").select("club_id, user_id, role, status").in("club_id", clubIds).limit(5000),
        supabaseAdmin.from("club_posts").select("club_id, created_at").in("club_id", clubIds).order("created_at", { ascending: false }).limit(2000),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];
  const owners = new Map((members ?? []).filter((m) => m.role === "owner").map((m) => [m.club_id as string, m.user_id as string | null]));
  const people = [...new Set([...claims.map((c) => c.user_id as string | null), ...owners.values()].filter((x): x is string => !!x))];
  const { data: profs } = people.length
    ? await supabaseAdmin.from("profiles").select("id, username, full_name, created_at").in("id", people)
    : { data: [] };
  const who = new Map((profs ?? []).map((p) => [p.id as string, p]));
  const clubBy = new Map((clubs ?? []).map((c) => [c.id as string, c]));
  const count = new Map<string, number>();
  for (const m of members ?? []) if (m.status === "active") count.set(m.club_id as string, (count.get(m.club_id as string) ?? 0) + 1);
  const lastPost = new Map<string, string>();
  for (const p of posts ?? []) if (!lastPost.has(p.club_id as string)) lastPost.set(p.club_id as string, p.created_at as string);

  const person = (id: string | null | undefined) => {
    const p = id ? who.get(id) : undefined;
    return p
      ? { username: (p.username as string | null) ?? null, name: ((p.full_name || p.username) as string | null) ?? "A member", joined: (p.created_at as string | null) ?? null }
      : null;
  };
  const rows: ClaimRow[] = claims.map((c) => {
    const club = clubBy.get(c.club_id as string);
    return {
      id: c.id as string,
      name: c.club_name as string,
      kind: c.kind as "claim" | "new",
      role: (c.role_text as string | null) ?? null,
      status: c.status as "open" | "ok" | "undone",
      at: c.created_at as string,
      by: person(c.user_id as string | null),
      owner: person(owners.get(c.club_id as string)),
      slug: (club?.slug as string | undefined) ?? null,
      place: [club?.city, club?.state].filter(Boolean).join(", "),
      verified: !!club?.verified_at,
      takesCards: !!club?.cards_ready,
      members: count.get(c.club_id as string) ?? 0,
      lastPost: lastPost.get(c.club_id as string) ?? null,
    };
  });

  return (
    <main className="min-h-screen px-6 pb-20 pt-28">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-1 font-display text-3xl text-white">Clubs</h1>
        <p className="mb-8 text-ocean-400">
          Everyone who claimed a club or added one. Their page works right away; this is where you check it&apos;s really
          theirs. <strong className="text-white">Undo</strong> closes the page, stops its payments and auctions, and lets
          someone else claim the club. Nothing is deleted, so you can put it back.
        </p>
        {error ? (
          <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            This needs a small database update first. Run 0128_club_claims_and_owner.sql in Supabase.
          </p>
        ) : (
          <ClubClaims rows={rows} />
        )}
      </div>
    </main>
  );
}
