import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { limit } from "@/lib/rateLimit";
import type { DealCandidate } from "@/lib/deals/shared";
import { memberName, notifyDeal } from "@/lib/deals/notify";

export const dynamic = "force-dynamic";

type Ad = { id: string; user_id: string; title: string; is_wanted: boolean; status: string; bumped_at: string };

async function ownAd(listingId: string | null | undefined, userId: string): Promise<Ad | null> {
  if (!listingId) return null;
  const { data } = await supabaseAdmin
    .from("listings")
    .select("id, user_id, title, is_wanted, status, bumped_at")
    .eq("id", listingId)
    .eq("user_id", userId)
    .maybeSingle();
  return (data as Ad | null) ?? null;
}

/** Members who messaged the owner about this ad and can still be picked, newest conversation first. */
async function candidatesFor(ad: Ad): Promise<(DealCandidate & { threadId: string })[]> {
  const { data: threadRows } = await supabaseAdmin
    .from("listing_threads")
    .select("id, buyer_id")
    .eq("listing_id", ad.id)
    .eq("seller_id", ad.user_id)
    .order("last_message_at", { ascending: false })
    .limit(100);
  const threads = (threadRows ?? []) as { id: string; buyer_id: string }[];
  if (!threads.length) return [];
  const ids = threads.map((t) => t.buyer_id);

  const [{ data: people }, { data: blocks }, { data: refused }] = await Promise.all([
    supabaseAdmin.from("profiles").select("id, username, full_name, avatar_url, deleted_at").in("id", ids),
    supabaseAdmin
      .from("user_blocks")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${ad.user_id},blocked_id.eq.${ad.user_id}`),
    // They already said "that wasn't me" for this sale, so don't let them be asked again.
    supabaseAdmin
      .from("listing_deals")
      .select("partner_id")
      .eq("listing_id", ad.id)
      .eq("sale_ref", ad.bumped_at)
      .eq("status", "not_me"),
  ]);
  const skip = new Set<string>((refused ?? []).map((r) => r.partner_id as string));
  for (const b of (blocks ?? []) as { blocker_id: string; blocked_id: string }[]) {
    skip.add(b.blocker_id === ad.user_id ? b.blocked_id : b.blocker_id);
  }
  type Person = { id: string; username: string | null; full_name: string | null; avatar_url: string | null; deleted_at: string | null };
  const byId = new Map(((people ?? []) as Person[]).map((p) => [p.id, p]));

  return threads.flatMap((t) => {
    const p = byId.get(t.buyer_id);
    if (!p || p.deleted_at || skip.has(p.id)) return [];
    return [{ id: p.id, name: p.username || p.full_name?.trim() || "A hobbyist", avatar: p.avatar_url, threadId: t.id }];
  });
}

/** The people an owner can pick from in "Who bought it?". */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const ad = await ownAd(new URL(request.url).searchParams.get("listingId"), user.id);
  if (!ad) return NextResponse.json({ error: "Ad not found." }, { status: 404 });
  const candidates: DealCandidate[] = (await candidatesFor(ad)).map(({ id, name, avatar }) => ({ id, name, avatar }));
  return NextResponse.json({ candidates });
}

/**
 * Mark an ad sold (or a Wanted ad found), with or without saying who to. Also
 * used to add the buyer afterwards, when the ad is already sold.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const limited = await limit("deal", request, user.id);
  if (limited) return limited;

  const { listingId, partnerId } = (await request.json().catch(() => ({}))) as {
    listingId?: string;
    partnerId?: string | null;
  };
  const ad = await ownAd(listingId, user.id);
  if (!ad) return NextResponse.json({ error: "Ad not found." }, { status: 404 });
  if (ad.status !== "active" && ad.status !== "sold") {
    return NextResponse.json({ error: "This ad isn't live, so it can't be marked sold." }, { status: 409 });
  }

  // Check the pick before changing anything: only someone who messaged about this ad counts.
  const partner = partnerId ? (await candidatesFor(ad)).find((c) => c.id === partnerId) : null;
  if (partnerId && !partner) {
    return NextResponse.json({ error: "Pick someone who messaged you about this ad." }, { status: 400 });
  }

  if (ad.status === "active") {
    const { error } = await supabaseAdmin
      .from("listings")
      .update({ status: "sold" })
      .eq("id", ad.id)
      .eq("user_id", user.id)
      .eq("status", "active");
    if (error) return NextResponse.json({ error: "Couldn't update it. Try again." }, { status: 500 });
  }
  if (!partner) return NextResponse.json({ ok: true });

  const { data: deal, error: dealError } = await supabaseAdmin
    .from("listing_deals")
    .insert({
      listing_id: ad.id,
      listing_title: ad.title,
      is_wanted: ad.is_wanted,
      owner_id: user.id,
      partner_id: partner.id,
      thread_id: partner.threadId,
      sale_ref: ad.bumped_at,
    })
    .select("id, thread_id")
    .single();
  if (dealError) {
    // 23505: this sale already has a buyer (a double tap, or a second tab).
    if (dealError.code === "23505") {
      return NextResponse.json({ error: "You already picked someone for this sale." }, { status: 409 });
    }
    console.error("[deals] insert", dealError.message);
    return NextResponse.json(
      { error: "The ad is marked sold, but we couldn't save who it went to. You can add them from My Listings." },
      { status: 500 }
    );
  }

  const me = await memberName(user.id);
  await notifyDeal(
    partner.id,
    ad.is_wanted ? `${me} says they got it from you` : `${me} marked you as the buyer`,
    ad.is_wanted ? `"${ad.title}": was that you? Tap to answer.` : `"${ad.title}": did you get it? Tap to answer.`,
    deal as { id: string; thread_id: string | null }
  );
  return NextResponse.json({ ok: true });
}

