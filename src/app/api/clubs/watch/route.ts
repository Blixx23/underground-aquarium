import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canViewDirectory } from "@/lib/clubs/directory";
import { limit } from "@/lib/rateLimit";

/**
 * "Notify me when they join" on an unclaimed club's page.
 *   POST { knownClubId, on: true | false }
 * When the club claims its page, everyone on the list gets a bell notification.
 */
export async function POST(req: Request) {
  let b: { knownClubId?: string; on?: boolean };
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  // Same gate as the directory itself while the club build is hidden.
  const view = await canViewDirectory();
  if (!view.ok) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const slow = await limit("clubWatch", req, user.id);
  if (slow) return slow;

  const { data: known } = await supabaseAdmin
    .from("known_clubs")
    .select("id, claimed_club_id, hidden")
    .eq("id", b.knownClubId ?? "")
    .maybeSingle();
  if (!known || known.hidden) return NextResponse.json({ error: "Club not found." }, { status: 404 });
  if (known.claimed_club_id) return NextResponse.json({ error: "This club is already here. Open its page to join." }, { status: 409 });

  if (b.on === false) {
    await supabaseAdmin.from("known_club_watchers").delete().eq("known_club_id", known.id).eq("user_id", user.id);
  } else {
    const { error } = await supabaseAdmin
      .from("known_club_watchers")
      .upsert({ known_club_id: known.id, user_id: user.id }, { onConflict: "known_club_id,user_id", ignoreDuplicates: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const { count } = await supabaseAdmin
    .from("known_club_watchers")
    .select("user_id", { count: "exact", head: true })
    .eq("known_club_id", known.id);
  return NextResponse.json({ ok: true, on: b.on !== false, count: count ?? 0 });
}
