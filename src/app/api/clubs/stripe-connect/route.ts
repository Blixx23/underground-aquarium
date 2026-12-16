import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { stripe } from "@/lib/stripe/server";
import { getClubViewer } from "@/lib/clubs/site";
import { CLUB_AUCTION_TERMS_VERSION, PLATFORM_FEE_BPS } from "@/lib/auctions/shared";
import { clubAcceptedTerms } from "@/lib/auctions/payments";

/**
 * Connect the club's OWN Stripe account (Standard) so it can run card-only online auctions.
 * The club is the seller: money lands in its account, and refunds and chargebacks are its own.
 * Separate from the older dues account, which keeps working as it is.
 * The club must agree to the Club Auction Terms (fee included) first; we record who and when.
 * Body: { clubId, agree }  ->  { url } to Stripe's sign-up, which comes back to Club HQ.
 */
export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    const { clubId, agree } = (await req.json().catch(() => ({}))) as { clubId?: string; agree?: boolean };

    const { data: club } = await supabaseAdmin
      .from("clubs")
      .select("id, slug, name, stripe_standard_account_id")
      .eq("id", clubId ?? "")
      .maybeSingle();
    if (!club) return NextResponse.json({ error: "Club not found." }, { status: 404 });
    const viewer = await getClubViewer(club.id, user.id);
    // The account belongs to the club, so only its owner or admins set it up.
    if (!viewer.isAdmin && !(viewer.isMember && ["owner", "admin"].includes(viewer.role ?? ""))) {
      return NextResponse.json({ error: "Only the club's owner or admins can connect Stripe." }, { status: 403 });
    }

    if (!(await clubAcceptedTerms(club.id))) {
      if (agree !== true) {
        return NextResponse.json({ error: "Please agree to the Club Auction Terms first." }, { status: 400 });
      }
      const { error: termsErr } = await supabaseAdmin.from("club_terms_acceptances").insert({
        club_id: club.id,
        user_id: user.id,
        terms: "club_auctions",
        version: CLUB_AUCTION_TERMS_VERSION,
        fee_bps: PLATFORM_FEE_BPS,
      });
      if (termsErr && !/duplicate|unique/i.test(termsErr.message)) throw new Error(termsErr.message);
    }

    let acct = club.stripe_standard_account_id as string | null;
    if (!acct) {
      const account = await stripe.accounts.create({
        type: "standard",
        email: user.email ?? undefined,
        business_profile: { name: club.name as string },
        metadata: { club_id: club.id as string, purpose: "club_auctions" },
      });
      acct = account.id;
      const { error } = await supabaseAdmin.from("clubs").update({ stripe_standard_account_id: acct }).eq("id", club.id);
      if (error) throw new Error(error.message);
    }

    const origin = req.headers.get("origin") ?? new URL(req.url).origin;
    const back = `${origin}/c/${club.slug}/admin?stripe=back#hq-auctions`;
    const link = await stripe.accountLinks.create({
      account: acct,
      refresh_url: back,
      return_url: back,
      type: "account_onboarding",
    });
    return NextResponse.json({ url: link.url });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Couldn't reach Stripe.";
    console.error("[club stripe connect]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
