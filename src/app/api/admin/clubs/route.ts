import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLUB_DIRECTORY_TAG } from "@/lib/clubs/directory";
import { isTeen } from "@/lib/age/server";
import { SOCIETY_SLUG } from "@/lib/config";

/**
 * Admin only: clubs people claimed or added. Body: { action, claimId, username? }
 *   ok         looks right (a club someone added now shows in the directory)
 *   undo       close the page and free the club up again
 *   restore    put an undone one back
 *   set_owner  hand the club to another member, e.g. when the organizer has gone quiet
 */
const WHY: Record<string, string> = {
  not_found: "That one is gone.",
  already_undone: "That one was already undone.",
  club_gone: "That club no longer exists.",
  not_undone: "That one isn't undone.",
  claimed_again: "Someone else has claimed this club since, so it can't go back. Undo theirs first if this one is right.",
  not_active: "Their membership isn't active.",
  already_owner: "They already run this club.",
};
const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

async function tell(userId: string | null | undefined, title: string, body: string, link: string) {
  if (userId) await supabaseAdmin.from("notifications").insert({ user_id: userId, type: "moderation", title, body, link });
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Not signed in.", 401);
  const { data: me } = await supabaseAdmin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) return err("Admins only.", 403);

  const b = (await req.json().catch(() => ({}))) as { action?: string; claimId?: string; username?: string };
  const { data: claim } = await supabaseAdmin.from("club_claims").select("*").eq("id", b.claimId ?? "").maybeSingle();
  if (!claim) return err(WHY.not_found, 404);
  const { data: club } = claim.club_id
    ? await supabaseAdmin.from("clubs").select("id, slug, name").eq("id", claim.club_id).maybeSingle()
    : { data: null };

  if (b.action === "ok") {
    if (claim.status !== "open") return err("That one was already decided.");
    const { error } = await supabaseAdmin
      .from("club_claims")
      .update({ status: "ok", decided_at: new Date().toISOString(), decided_by: user.id })
      .eq("id", claim.id);
    if (error) return err(error.message, 500);
    if (claim.kind === "new" && claim.known_club_id) {
      await supabaseAdmin.from("known_clubs").update({ listed: true }).eq("id", claim.known_club_id);
      revalidateTag(CLUB_DIRECTORY_TAG, { expire: 0 });
    }
    return NextResponse.json({ ok: true });
  }

  if (b.action === "undo" || b.action === "restore") {
    if (club?.slug === SOCIETY_SLUG) return err("The Society can't be changed here.");
    const { data, error } = await supabaseAdmin.rpc(b.action === "undo" ? "undo_club_claim" : "restore_club_claim", {
      p_claim: claim.id,
      p_admin: user.id,
    });
    if (error) return err(error.message, 500);
    const r = data as { ok: boolean; error?: string; user_id?: string | null };
    if (!r.ok) return err(WHY[r.error ?? ""] ?? "That didn't work.");
    revalidateTag(CLUB_DIRECTORY_TAG, { expire: 0 });
    if (b.action === "undo") {
      await tell(
        r.user_id,
        `The ${claim.club_name} page was closed`,
        "We couldn't confirm it was set up by the club. If that's a mistake, email support@undergroundaquarium.com and we'll sort it out.",
        "/help"
      );
    } else {
      const { data: back } = await supabaseAdmin.from("clubs").select("slug").eq("id", claim.club_id).maybeSingle();
      await tell(r.user_id, `The ${claim.club_name} page is back`, "Sorry about that. Everything is where you left it.", `/c/${back?.slug}/admin`);
    }
    return NextResponse.json({ ok: true });
  }

  if (b.action === "set_owner") {
    if (!club || claim.status === "undone") return err("Restore this club first.");
    if (club.slug === SOCIETY_SLUG) return err("The Society can't be changed here.");
    const username = (b.username ?? "").trim().replace(/^@/, "");
    if (!username) return err("Enter a username.");
    const { data: person } = await supabaseAdmin
      .from("profiles")
      .select("id, username")
      .ilike("username", username.replace(/[%_\\]/g, "\\$&"))
      .maybeSingle();
    if (!person) return err(`No member called ${username}.`, 404);
    if (await isTeen(person.id as string)) return err("The owner has to be 18 or older.");
    let { data: row } = await supabaseAdmin
      .from("club_members")
      .select("id, status")
      .eq("club_id", club.id)
      .eq("user_id", person.id)
      .maybeSingle();
    if (!row) {
      const { data: added, error } = await supabaseAdmin
        .from("club_members")
        .insert({ club_id: club.id, user_id: person.id, role: "member", tier: "individual", status: "active" })
        .select("id, status")
        .single();
      if (error || !added) return err(error?.message ?? "Couldn't add them to the club.", 500);
      row = added;
    } else if (row.status !== "active") {
      await supabaseAdmin.from("club_members").update({ status: "active" }).eq("id", row.id);
    }
    const { data, error } = await supabaseAdmin.rpc("transfer_club_owner", { p_club: club.id, p_member: row.id });
    if (error) return err(error.message, 500);
    const r = data as { ok: boolean; error?: string };
    if (!r.ok) return err(WHY[r.error ?? ""] ?? "Couldn't change the owner.");
    await tell(person.id as string, `You now run ${club.name}`, "We made you the owner of this club. Everything is in Club HQ.", `/c/${club.slug}/admin`);
    return NextResponse.json({ ok: true });
  }

  return err("Unknown action.");
}
