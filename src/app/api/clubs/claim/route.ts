import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canViewDirectory } from "@/lib/clubs/directory";
import { OVER_LIMIT, TEEN_CLUB_OWNER, openClub, overClaimLimit, type KnownRow } from "@/lib/clubs/claims";
import { isTeen } from "@/lib/age/server";
import { limit } from "@/lib/rateLimit";

/**
 * Claim a club from our known-clubs list. Makes the club's real page (starting as a
 * New club, in the hidden test build), makes the claimer its owner, and links the
 * known-clubs entry so its Unclaimed page sends people to the real one. The admins are told
 * and can undo it (lib/clubs/claims.ts, /admin/clubs).
 * Body: { knownClubId, role }
 */

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function POST(req: Request) {
  let b: { knownClubId?: string; role?: string };
  try {
    b = await req.json();
  } catch {
    return err("Invalid request.");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);
  const view = await canViewDirectory();
  if (!view.ok) return err("Not found.", 404);
  const slow = await limit("clubClaim", req, user.id);
  if (slow) return slow;

  const role = (b.role ?? "").trim().slice(0, 60);
  if (!role) return err("Tell us your role in the club.");

  const { data: known } = await supabaseAdmin
    .from("known_clubs")
    .select("id, slug, name, city, region, claimed_club_id, hidden")
    .eq("id", b.knownClubId ?? "")
    .maybeSingle();
  if (!known || known.hidden) return err("Club not found.", 404);
  if (known.claimed_club_id) return err("Someone has already claimed this club. If that's wrong, message us from the Help page.");

  if (await isTeen(user.id)) return err(TEEN_CLUB_OWNER, 403);
  if (!view.isAdmin) {
    if (await overClaimLimit(user.id)) return err(OVER_LIMIT);
    // We already undid this person's claim on this club once.
    const { count: undone } = await supabaseAdmin
      .from("club_claims")
      .select("id", { count: "exact", head: true })
      .eq("known_club_id", known.id)
      .eq("user_id", user.id)
      .eq("status", "undone");
    if (undone) return err("We closed your page for this club before. Message us from the Help page and we'll sort it out.", 403);
  }

  const opened = await openClub(known as KnownRow, user.id, role, "claim");
  if (!opened.ok) return err(opened.error, opened.status);
  await tellWatchers(known.id as string, known.name as string, opened.slug, user.id);
  return NextResponse.json({ ok: true, slug: opened.slug });
}

/** Everyone who tapped "Notify me when they join" hears the club is here, then the list is cleared. */
async function tellWatchers(knownClubId: string, clubName: string, slug: string, claimerId: string) {
  try {
    const { data: rows } = await supabaseAdmin
      .from("known_club_watchers")
      .select("user_id")
      .eq("known_club_id", knownClubId);
    const ids = (rows ?? []).map((r) => r.user_id as string).filter((id) => id && id !== claimerId);
    const notes = ids.map((uid) => ({
      user_id: uid,
      type: "club_joined",
      title: `${clubName} is on Underground Aquarium`,
      body: "You asked to hear when they joined. Open their page to join the club.",
      link: `/c/${slug}`,
    }));
    for (let i = 0; i < notes.length; i += 500) {
      await supabaseAdmin.from("notifications").insert(notes.slice(i, i + 500));
    }
    await supabaseAdmin.from("known_club_watchers").delete().eq("known_club_id", knownClubId);
  } catch (e) {
    // Never undo a claim over a notification.
    console.error("[club claim watchers]", e);
  }
}
