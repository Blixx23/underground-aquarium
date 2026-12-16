import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClubViewer, readFeatures } from "@/lib/clubs/site";
import { MAX_MEMBERSHIP_TYPES } from "@/lib/clubs/membershipTypes";

/**
 * Officers manage their club's membership types.
 *   save   { clubId, id?, name, description?, priceCents, period: "year" | "lifetime", household?, householdMax? }
 *   toggle { id, active }      turning one off keeps it on members who already have it
 *   move   { id, dir: "up" | "down" }
 *   assign { memberId, typeId | null }   set a member's type (and their plan to match)
 */
const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(b.action ?? "");

  // Find the club.
  let clubId = typeof b.clubId === "string" ? b.clubId : null;
  if (action === "toggle" || action === "move" || (action === "save" && b.id)) {
    const { data } = await supabaseAdmin.from("club_membership_types").select("club_id").eq("id", String(b.id ?? "")).maybeSingle();
    if (!data) return err("That membership type is gone.", 404);
    clubId = data.club_id as string;
  }
  if (action === "assign") {
    const { data } = await supabaseAdmin.from("club_members").select("club_id").eq("id", String(b.memberId ?? "")).maybeSingle();
    if (!data) return err("That member is gone.", 404);
    clubId = data.club_id as string;
  }
  const { data: club } = await supabaseAdmin.from("clubs").select("id, features").eq("id", clubId ?? "").maybeSingle();
  if (!club) return err("Club not found.", 404);
  if (!readFeatures(club.features).beta) return err("Membership types aren't on for this club yet.", 403);
  const viewer = await getClubViewer(club.id, user.id);
  if (!viewer.isOfficer) return err("Only officers can change memberships.", 403);

  switch (action) {
    case "save": {
      const name = String(b.name ?? "").trim().slice(0, 40);
      if (!name) return err("Give the membership a name, like Adult or Youth.");
      const price = Math.round(Number(b.priceCents));
      if (!Number.isFinite(price) || price < 0 || price > 1_000_000) return err("Enter a price in dollars.");
      const period = b.period === "lifetime" ? "lifetime" : "year";
      const description = String(b.description ?? "").trim().slice(0, 200) || null;
      const household = b.household === true;
      const householdMax = Math.min(12, Math.max(2, Math.round(Number(b.householdMax ?? 5)) || 5));
      if (b.id) {
        const { error } = await supabaseAdmin
          .from("club_membership_types")
          .update({ name, description, price_cents: price, period, household, household_max: householdMax })
          .eq("id", String(b.id));
        if (error) return err(error.message, 500);
      } else {
        const { count } = await supabaseAdmin
          .from("club_membership_types")
          .select("id", { count: "exact", head: true })
          .eq("club_id", club.id)
          .eq("active", true);
        if ((count ?? 0) >= MAX_MEMBERSHIP_TYPES) return err(`A club can offer up to ${MAX_MEMBERSHIP_TYPES} memberships.`);
        const { error } = await supabaseAdmin
          .from("club_membership_types")
          .insert({ club_id: club.id, name, description, price_cents: price, period, household, household_max: householdMax, position: count ?? 0 });
        if (error) return err(error.message, 500);
      }
      return NextResponse.json({ ok: true });
    }
    case "toggle": {
      const { error } = await supabaseAdmin.from("club_membership_types").update({ active: b.active === true }).eq("id", String(b.id));
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }
    case "move": {
      const { data } = await supabaseAdmin
        .from("club_membership_types")
        .select("id")
        .eq("club_id", club.id)
        .order("position")
        .order("created_at");
      const ids = (data ?? []).map((r) => r.id as string);
      const i = ids.indexOf(String(b.id));
      const j = b.dir === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= ids.length) return NextResponse.json({ ok: true });
      [ids[i], ids[j]] = [ids[j], ids[i]];
      for (let k = 0; k < ids.length; k++) {
        await supabaseAdmin.from("club_membership_types").update({ position: k }).eq("id", ids.at(k)!);
      }
      return NextResponse.json({ ok: true });
    }
    case "assign": {
      const typeId = typeof b.typeId === "string" && b.typeId ? b.typeId : null;
      let tier: string | undefined;
      if (typeId) {
        const { data: t } = await supabaseAdmin
          .from("club_membership_types")
          .select("period, club_id")
          .eq("id", typeId)
          .maybeSingle();
        if (!t || t.club_id !== club.id) return err("That membership isn't this club's.");
        tier = t.period === "lifetime" ? "lifetime" : "individual";
      }
      const { error } = await supabaseAdmin
        .from("club_members")
        .update({ membership_type_id: typeId, ...(tier ? { tier } : {}) })
        .eq("id", String(b.memberId));
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }
    default:
      return err("Unknown action.");
  }
}
