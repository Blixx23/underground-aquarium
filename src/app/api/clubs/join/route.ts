import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canSeeClubSite, getClubViewer, readFeatures } from "@/lib/clubs/site";

/**
 * Joining and leaving a local club.
 *   join    { clubId }   in right away, or a request officers OK (if the club asks for that)
 *   cancel  { clubId }   take back a join request
 *   leave   { clubId }
 */
const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);
  const b = (await req.json().catch(() => ({}))) as { clubId?: string; action?: string };
  const { data: club } = await supabaseAdmin.from("clubs").select("id, name, slug, features").eq("id", b.clubId ?? "").maybeSingle();
  if (!club) return err("Club not found.", 404);
  const features = readFeatures(club.features);
  const viewer = await getClubViewer(club.id, user.id);
  if (!canSeeClubSite(features, viewer)) return err("Club not found.", 404);

  const { data: me } = await supabaseAdmin
    .from("club_members")
    .select("id, role, status, family_primary_id")
    .eq("club_id", club.id)
    .eq("user_id", user.id)
    .maybeSingle();

  switch (b.action) {
    case "join": {
      if (me?.status === "active") return NextResponse.json({ ok: true, status: "active" });
      if (me?.status === "pending") return NextResponse.json({ ok: true, status: "pending" });
      const status = features.join_approval ? "pending" : "active";
      const { data: prof } = await supabaseAdmin.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle();
      const name = (prof?.full_name || prof?.username || "A new member") as string;
      const { error } = me
        ? await supabaseAdmin.from("club_members").update({ status }).eq("id", me.id)
        : await supabaseAdmin.from("club_members").insert({
            club_id: club.id,
            user_id: user.id,
            display_name: name,
            role: "member",
            status,
            tier: "individual",
          });
      if (error) return err(error.message, 500);

      // Officers hear about it in the bell.
      const { data: officers } = await supabaseAdmin
        .from("club_members")
        .select("user_id")
        .eq("club_id", club.id)
        .eq("status", "active")
        .in("role", ["owner", "admin", "officer"]);
      const rows = (officers ?? [])
        .filter((o) => o.user_id && o.user_id !== user.id)
        .map((o) => ({
          user_id: o.user_id,
          type: "club_post",
          title: status === "pending" ? `${name} asked to join ${club.name}` : `${name} joined ${club.name}`,
          body: status === "pending" ? "OK it in Club HQ under Member requests." : "Say hi on the club feed.",
          link: status === "pending" ? `/c/${club.slug}/admin` : `/c/${club.slug}`,
        }));
      if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
      return NextResponse.json({ ok: true, status });
    }

    case "cancel": {
      if (me?.status !== "pending") return NextResponse.json({ ok: true });
      await supabaseAdmin.from("club_members").delete().eq("id", me.id);
      return NextResponse.json({ ok: true });
    }

    case "leave": {
      if (!me) return NextResponse.json({ ok: true });
      if (me.role === "owner") return err("You're the club's owner. Hand the club to another officer in Club HQ before leaving.");
      const { count } = await supabaseAdmin
        .from("club_members")
        .select("id", { count: "exact", head: true })
        .eq("family_primary_id", me.id);
      if (count) return err("You pay for a family plan. Take everyone off it first, on the About tab.");
      const { error } = await supabaseAdmin.from("club_members").delete().eq("id", me.id);
      if (error) {
        // Members with payment history are kept on the books (as lapsed) rather than deleted.
        const { error: e2 } = await supabaseAdmin
          .from("club_members")
          .update({ status: "lapsed", role: "member", paid_through: null })
          .eq("id", me.id);
        if (e2) return err(e2.message, 500);
      }
      return NextResponse.json({ ok: true });
    }

    default:
      return err("Unknown action.");
  }
}
