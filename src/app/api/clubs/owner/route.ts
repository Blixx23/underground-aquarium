import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isTeen } from "@/lib/age/server";
import { SOCIETY_SLUG } from "@/lib/config";

/**
 * The club's owner hands it to another member. Body: { clubId, memberId }
 * The old owner stays on as an admin. Site admins do this from /admin/clubs instead.
 */
const WHY: Record<string, string> = {
  not_found: "That member isn't in this club anymore.",
  no_account: "They need an Underground Aquarium account first.",
  not_active: "Only an active member can take over.",
  already_owner: "They already run this club.",
};

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { clubId?: string; memberId?: string };
  const { data: club } = await supabaseAdmin.from("clubs").select("id, slug, name").eq("id", b.clubId ?? "").maybeSingle();
  if (!club || club.slug === SOCIETY_SLUG) return NextResponse.json({ error: "Club not found." }, { status: 404 });
  const { data: me } = await supabaseAdmin
    .from("club_members")
    .select("role, status")
    .eq("club_id", club.id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (me?.role !== "owner" || me.status !== "active") {
    return NextResponse.json({ error: "Only the club's owner can hand it over." }, { status: 403 });
  }
  const { data: target } = await supabaseAdmin
    .from("club_members")
    .select("user_id")
    .eq("id", b.memberId ?? "")
    .eq("club_id", club.id)
    .maybeSingle();
  if (await isTeen(target?.user_id as string | null)) {
    return NextResponse.json({ error: "The owner has to be 18 or older." }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin.rpc("transfer_club_owner", { p_club: club.id, p_member: b.memberId ?? null });
  if (error) return NextResponse.json({ error: "Couldn't change the owner. Try again." }, { status: 500 });
  const r = data as { ok: boolean; error?: string; user_id?: string };
  if (!r.ok) return NextResponse.json({ error: WHY[r.error ?? ""] ?? "Couldn't change the owner." }, { status: 400 });

  await supabaseAdmin.from("notifications").insert({
    user_id: r.user_id,
    type: "club_owner",
    title: `You now run ${club.name}`,
    body: "The last owner handed the club to you. Everything is in Club HQ, and you can hand it on from there too.",
    link: `/c/${club.slug}/admin`,
  });
  return NextResponse.json({ ok: true });
}
