import "server-only";
import { revalidateTag } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLUB_DIRECTORY_TAG, MAX_CLAIMS_PER_USER } from "@/lib/clubs/directory";

/**
 * Setting up a club page for someone, whether they claimed a club on our list or added one
 * that wasn't. It works right away (we don't make clubs wait), and every one is logged in
 * club_claims so the admins hear about it and can undo it in one tap (/admin/clubs).
 */

export type KnownRow = { id: string; name: string; slug: string; city: string | null; region: string | null };
export type OpenResult = { ok: true; slug: string } | { ok: false; error: string; status: number };

export const TEEN_CLUB_OWNER = "You need to be 18 or older to run a club page. Ask an adult in the club to set it up.";

/** How many club pages this person already set up (admins aren't limited). */
export async function overClaimLimit(userId: string): Promise<boolean> {
  const { count } = await supabaseAdmin
    .from("known_clubs")
    .select("id", { count: "exact", head: true })
    .eq("claimed_by", userId);
  return (count ?? 0) >= MAX_CLAIMS_PER_USER;
}
export const OVER_LIMIT = `One account can claim up to ${MAX_CLAIMS_PER_USER} clubs. Message us from the Help page if you run more.`;

export async function openClub(known: KnownRow, userId: string, role: string, kind: "claim" | "new"): Promise<OpenResult> {
  // A club page address that's free.
  let slug = known.slug;
  for (let i = 2; i < 50; i++) {
    const { data: taken } = await supabaseAdmin.from("clubs").select("id").eq("slug", slug).maybeSingle();
    if (!taken) break;
    slug = `${known.slug}-${i}`;
  }

  const { data: club, error: clubErr } = await supabaseAdmin
    .from("clubs")
    .insert({
      name: known.name,
      slug,
      city: known.city,
      state: known.region,
      created_by: userId,
      // Stays inside the hidden test build until the club pages go public.
      features: { beta: true },
    })
    .select("id, slug")
    .single();
  if (clubErr || !club) return { ok: false, error: clubErr?.message ?? "Couldn't set up the club.", status: 500 };

  const { error: memberErr } = await supabaseAdmin.from("club_members").insert({
    club_id: club.id,
    user_id: userId,
    role: "owner",
    tier: "individual",
    status: "active",
    officer_title: role,
  });

  // Link the list entry, only if nobody beat us to it.
  const { data: linked } = await supabaseAdmin
    .from("known_clubs")
    .update({ claimed_club_id: club.id, claimed_by: userId, claimed_at: new Date().toISOString() })
    .eq("id", known.id)
    .is("claimed_club_id", null)
    .select("id");

  if (memberErr || !linked?.length) {
    await supabaseAdmin.from("club_members").delete().eq("club_id", club.id);
    await supabaseAdmin.from("clubs").delete().eq("id", club.id);
    return {
      ok: false,
      error: memberErr
        ? memberErr.message
        : "Someone claimed this club a moment ago. If that's wrong, message us from the Help page.",
      status: memberErr ? 500 : 409,
    };
  }

  const { error: logErr } = await supabaseAdmin.from("club_claims").insert({
    club_id: club.id,
    known_club_id: known.id,
    user_id: userId,
    kind,
    role_text: role,
    club_name: known.name,
  });
  if (logErr) console.error("[club claim log]", logErr.message);
  await tellAdmins(known, userId, role, kind);
  revalidateTag(CLUB_DIRECTORY_TAG, { expire: 0 });
  return { ok: true, slug: club.slug as string };
}

/** Best effort: a missed notice never undoes a claim, and the admin badge still counts it. */
async function tellAdmins(known: KnownRow, userId: string, role: string, kind: "claim" | "new") {
  try {
    const [{ data: who }, { data: admins }] = await Promise.all([
      supabaseAdmin.from("profiles").select("username, full_name").eq("id", userId).maybeSingle(),
      supabaseAdmin.from("profiles").select("id").eq("is_admin", true),
    ]);
    const name = (who?.full_name as string) || (who?.username as string) || "A member";
    const place = [known.city, known.region].filter(Boolean).join(", ");
    const rows = (admins ?? []).map((a) => ({
      user_id: a.id as string,
      type: "moderation",
      title: kind === "new" ? `New club added: ${known.name}` : `${known.name} was claimed`,
      body: `${name} says they're the ${role}${place ? ` (${place})` : ""}. Tap to check it. You can undo it there.`,
      link: "/admin/clubs",
    }));
    if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
  } catch (e) {
    console.error("[club claim notice]", e);
  }
}

/** Lowercase words with "the", "club", "society" and so on taken out, to spot the same club twice. */
export function clubNameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && !["the", "of", "and", "club", "society", "association", "assoc", "inc", "aquarium", "aquarist", "aquarists", "fish", "tropical", "group"].includes(w))
    .join(" ");
}
