import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLUB_DIRECTORY_TAG, MAX_CLAIMS_PER_USER, canViewDirectory } from "@/lib/clubs/directory";
import { limit } from "@/lib/rateLimit";

/**
 * Claim a club from our known-clubs list. Makes the club's real page (starting as a
 * New club, in the hidden test build), makes the claimer its owner, and links the
 * known-clubs entry so its Unclaimed page sends people to the real one.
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

  if (!view.isAdmin) {
    const { count } = await supabaseAdmin
      .from("known_clubs")
      .select("id", { count: "exact", head: true })
      .eq("claimed_by", user.id);
    if ((count ?? 0) >= MAX_CLAIMS_PER_USER) {
      return err(`One account can claim up to ${MAX_CLAIMS_PER_USER} clubs. Message us from the Help page if you run more.`);
    }
  }

  // A club page address that's free.
  let slug = known.slug as string;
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
      created_by: user.id,
      // Stays inside the hidden test build until the club pages go public.
      features: { beta: true },
    })
    .select("id, slug")
    .single();
  if (clubErr || !club) return err(clubErr?.message ?? "Couldn't set up the club.", 500);

  const { error: memberErr } = await supabaseAdmin.from("club_members").insert({
    club_id: club.id,
    user_id: user.id,
    role: "owner",
    tier: "individual",
    status: "active",
    officer_title: role,
  });

  // Link the list entry, only if nobody beat us to it.
  const { data: linked } = await supabaseAdmin
    .from("known_clubs")
    .update({ claimed_club_id: club.id, claimed_by: user.id, claimed_at: new Date().toISOString() })
    .eq("id", known.id)
    .is("claimed_club_id", null)
    .select("id");

  if (memberErr || !linked?.length) {
    await supabaseAdmin.from("club_members").delete().eq("club_id", club.id);
    await supabaseAdmin.from("clubs").delete().eq("id", club.id);
    return err(
      memberErr ? memberErr.message : "Someone claimed this club a moment ago. If that's wrong, message us from the Help page.",
      memberErr ? 500 : 409
    );
  }

  revalidateTag(CLUB_DIRECTORY_TAG, { expire: 0 });
  await tellWatchers(known.id as string, known.name as string, club.slug as string, user.id);
  return NextResponse.json({ ok: true, slug: club.slug });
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
