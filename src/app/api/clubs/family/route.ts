import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { syncFamily } from "@/lib/clubs/family";

/**
 * Family (household) plans.
 *   invite   main member  { clubId, username }            someone with an account; they must accept
 *   add_name main member  { clubId, name, email? }         someone without an account (often a kid)
 *   remove   main member or officer { memberId }           take someone off the plan
 *   cancel   main member  { inviteId }
 *   accept / decline  the invited person  { inviteId }
 *   leave    a family member  { clubId }                   take yourself off someone's plan
 */
const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

type Main = { id: string; club_id: string; display_name: string | null; membership_type_id: string | null; paid_through: string | null };

/** The signed-in member's own row, if they're the main member on a household plan. */
async function mainMember(clubId: string, userId: string): Promise<{ main: Main; max: number } | string> {
  const { data: me } = await supabaseAdmin
    .from("club_members")
    .select("id, club_id, display_name, membership_type_id, paid_through, family_primary_id, status")
    .eq("club_id", clubId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!me || me.status !== "active") return "Join the club first.";
  if (me.family_primary_id) return "You're on someone else's family plan.";
  if (!me.membership_type_id) return "Pick a family membership first.";
  const { data: t } = await supabaseAdmin
    .from("club_membership_types")
    .select("household, household_max")
    .eq("id", me.membership_type_id)
    .maybeSingle();
  if (!t?.household) return "Your membership doesn't cover a household.";
  return { main: me as Main, max: (t.household_max as number) ?? 5 };
}

async function spaceLeft(mainId: string, max: number) {
  const [{ count: on }, { count: waiting }] = await Promise.all([
    supabaseAdmin.from("club_members").select("id", { count: "exact", head: true }).eq("family_primary_id", mainId),
    supabaseAdmin.from("club_family_invites").select("id", { count: "exact", head: true }).eq("primary_member_id", mainId).eq("status", "pending"),
  ]);
  // The main member counts as one of the people.
  return max - 1 - (on ?? 0) - (waiting ?? 0);
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(b.action ?? "");
  const clubId = typeof b.clubId === "string" ? b.clubId : "";

  switch (action) {
    case "invite": {
      const m = await mainMember(clubId, user.id);
      if (typeof m === "string") return err(m, 403);
      if ((await spaceLeft(m.main.id, m.max)) <= 0) return err(`Your plan covers up to ${m.max} people.`);
      const username = String(b.username ?? "").trim().replace(/^@/, "");
      if (!username) return err("Type their username.");
      const { data: p } = await supabaseAdmin.from("profiles").select("id, username").ilike("username", username).maybeSingle();
      if (!p) return err("No account with that username. You can add them by name instead.");
      if (p.id === user.id) return err("That's you.");
      const { data: already } = await supabaseAdmin
        .from("club_members")
        .select("id, family_primary_id")
        .eq("club_id", m.main.club_id)
        .eq("user_id", p.id)
        .maybeSingle();
      if (already?.family_primary_id === m.main.id) return err("They're already on your plan.");
      const { data: inv, error } = await supabaseAdmin
        .from("club_family_invites")
        .insert({ club_id: m.main.club_id, primary_member_id: m.main.id, user_id: p.id })
        .select("id")
        .single();
      if (error || !inv) return err(/duplicate|unique/i.test(error?.message ?? "") ? "They already have an invite waiting." : error?.message ?? "Couldn't invite them.", 409);
      const [{ data: club }, { data: me }] = await Promise.all([
        supabaseAdmin.from("clubs").select("name, slug").eq("id", m.main.club_id).maybeSingle(),
        supabaseAdmin.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle(),
      ]);
      await supabaseAdmin.from("notifications").insert({
        user_id: p.id,
        type: "club_post",
        title: `${me?.full_name || me?.username || "Someone"} added you to their family plan`,
        body: `In ${club?.name ?? "a club"}. Accept to join the club as part of their household.`,
        link: `/c/${club?.slug ?? ""}/family/${inv.id}`,
      });
      return NextResponse.json({ ok: true });
    }

    case "add_name": {
      const m = await mainMember(clubId, user.id);
      if (typeof m === "string") return err(m, 403);
      if ((await spaceLeft(m.main.id, m.max)) <= 0) return err(`Your plan covers up to ${m.max} people.`);
      const name = String(b.name ?? "").trim().slice(0, 60);
      if (!name) return err("Type their name.");
      const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200) || null;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("That email doesn't look right.");
      const { error } = await supabaseAdmin.from("club_members").insert({
        club_id: m.main.club_id,
        user_id: null,
        display_name: name,
        email,
        role: "member",
        status: "active",
        tier: "individual",
        family_primary_id: m.main.id,
      });
      if (error) return err(error.message, 500);
      await syncFamily(m.main.id);
      return NextResponse.json({ ok: true });
    }

    case "remove": {
      const { data: row } = await supabaseAdmin
        .from("club_members")
        .select("id, club_id, family_primary_id, user_id")
        .eq("id", String(b.memberId ?? ""))
        .maybeSingle();
      if (!row?.family_primary_id) return err("That person isn't on a family plan.", 404);
      const { data: main } = await supabaseAdmin.from("club_members").select("user_id").eq("id", row.family_primary_id).maybeSingle();
      const { data: off } = await supabaseAdmin
        .from("club_members")
        .select("role, status")
        .eq("club_id", row.club_id)
        .eq("user_id", user.id)
        .maybeSingle();
      const isOfficer = off?.status === "active" && ["owner", "admin", "officer"].includes(off.role as string);
      if (main?.user_id !== user.id && !isOfficer) return err("Only the main member or an officer can do that.", 403);
      // People with accounts stay in the club, just off the plan (and unpaid). Name-only people are removed.
      const { error } = row.user_id
        ? await supabaseAdmin
            .from("club_members")
            .update({ family_primary_id: null, paid_through: null, membership_type_id: null, status: "lapsed" })
            .eq("id", row.id)
        : await supabaseAdmin.from("club_members").delete().eq("id", row.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "cancel": {
      const { data: inv } = await supabaseAdmin
        .from("club_family_invites")
        .select("id, primary_member_id")
        .eq("id", String(b.inviteId ?? ""))
        .maybeSingle();
      if (!inv) return err("That invite is gone.", 404);
      const { data: main } = await supabaseAdmin.from("club_members").select("user_id").eq("id", inv.primary_member_id).maybeSingle();
      if (main?.user_id !== user.id) return err("Only the person who sent it can cancel it.", 403);
      await supabaseAdmin.from("club_family_invites").update({ status: "cancelled", answered_at: new Date().toISOString() }).eq("id", inv.id);
      return NextResponse.json({ ok: true });
    }

    case "accept":
    case "decline": {
      const { data: inv } = await supabaseAdmin
        .from("club_family_invites")
        .select("id, club_id, primary_member_id, user_id, status")
        .eq("id", String(b.inviteId ?? ""))
        .maybeSingle();
      if (!inv || inv.user_id !== user.id) return err("That invite isn't for you.", 404);
      if (inv.status !== "pending") return err("That invite has already been answered or cancelled.");
      const now = new Date().toISOString();
      if (action === "decline") {
        await supabaseAdmin.from("club_family_invites").update({ status: "declined", answered_at: now }).eq("id", inv.id);
        return NextResponse.json({ ok: true });
      }
      const { data: club } = await supabaseAdmin.from("clubs").select("slug").eq("id", inv.club_id).maybeSingle();
      const { data: existing } = await supabaseAdmin
        .from("club_members")
        .select("id")
        .eq("club_id", inv.club_id)
        .eq("user_id", user.id)
        .maybeSingle();
      const { data: prof } = await supabaseAdmin.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle();
      const { error } = existing
        ? await supabaseAdmin.from("club_members").update({ family_primary_id: inv.primary_member_id }).eq("id", existing.id)
        : await supabaseAdmin.from("club_members").insert({
            club_id: inv.club_id,
            user_id: user.id,
            display_name: prof?.full_name || prof?.username || null,
            role: "member",
            status: "active",
            tier: "individual",
            family_primary_id: inv.primary_member_id,
          });
      if (error) return err(error.message, 500);
      await supabaseAdmin.from("club_family_invites").update({ status: "accepted", answered_at: now }).eq("id", inv.id);
      await syncFamily(inv.primary_member_id as string);
      return NextResponse.json({ ok: true, slug: club?.slug ?? "" });
    }

    case "leave": {
      const { data: me } = await supabaseAdmin
        .from("club_members")
        .select("id, family_primary_id, user_id")
        .eq("club_id", clubId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!me?.family_primary_id) return err("You're not on a family plan.");
      const { error } = await supabaseAdmin
        .from("club_members")
        .update({ family_primary_id: null, paid_through: null, membership_type_id: null, status: "lapsed" })
        .eq("id", me.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    default:
      return err("Unknown action.");
  }
}
