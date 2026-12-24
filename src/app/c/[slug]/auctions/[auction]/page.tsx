import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarClock, MapPin, Settings } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLUB_PAGES_PUBLIC, canSeeClubSite, getClubViewer, readFeatures } from "@/lib/clubs/site";
import { shareMeta } from "@/lib/seo/share";
import { auctionPhase, loadAuction, loadLots, money, myLeads } from "@/lib/auctions/core";
import AuctionLive from "./AuctionLive";
import AddLot from "./AddLot";
import When from "./When";
import PayBanner from "./PayBanner";
import { isTeen } from "@/lib/age/server";
import { TEEN_AUCTIONS } from "@/lib/age/rules";
import { confirmAuctionCheckout } from "@/lib/auctions/payments";

type P = { params: Promise<{ slug: string; auction: string }>; searchParams: Promise<{ paid?: string }> };

/** Stays out of search either way; once clubs are public, a shared auction link gets its own title and picture. */
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const robots = { index: false, follow: false };
  if (!CLUB_PAGES_PUBLIC) return { robots };
  const { slug, auction: auctionSlug } = await params;
  const { data: club } = await supabaseAdmin.from("clubs").select("id, name, features").eq("slug", slug).maybeSingle();
  const f = readFeatures(club?.features);
  const a = club && f.beta && !f.test ? await loadAuction(club.id, auctionSlug) : null;
  if (!club || !a || a.status === "draft" || a.status === "cancelled") return { robots };
  return {
    title: a.title,
    description: `${a.title}, an online auction hosted by ${club.name}. See the lots and bid on Underground Aquarium.`,
    robots,
    ...shareMeta({ path: `/c/${slug}/auctions/${auctionSlug}`, alt: `${a.title}, hosted by ${club.name}` }),
  };
}

export default async function AuctionPage({ params, searchParams }: P) {
  const { slug, auction: auctionSlug } = await params;
  const { paid: paidSession } = await searchParams;
  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("id, name, slug, features, stripe_standard_account_id")
    .eq("slug", slug)
    .maybeSingle();
  if (!club) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const viewer = await getClubViewer(club.id, user?.id ?? null);
  // Same rule as the club page while we test: admins and the club's members only.
  if (!canSeeClubSite(readFeatures(club.features), viewer)) redirect("/society");

  const auction = await loadAuction(club.id, auctionSlug);
  if (!auction || (auction.status === "draft" && !viewer.isOfficer)) notFound();

  // Back from Stripe: confirm with Stripe straight away, so the page shows it paid.
  let justPaid = false;
  if (paidSession && club.stripe_standard_account_id) {
    justPaid = (await confirmAuctionCheckout(paidSession, club.stripe_standard_account_id as string)) > 0;
  }

  const lots = await loadLots(auction.id);
  // Under 18 can look, but not bid or sell (the same line the Classifieds draw).
  const teen = await isTeen(viewer.userId);
  // What this member won here.
  const { data: wins } = viewer.userId
    ? await supabaseAdmin
        .from("auction_results")
        .select("price_cents, paid_status, pay_by")
        .eq("auction_id", auction.id)
        .eq("winner_id", viewer.userId)
    : { data: [] as { price_cents: number; paid_status: string; pay_by: string | null }[] };
  const owedRows = (wins ?? []).filter((w) => w.paid_status === "unpaid");
  const paidRows = (wins ?? []).filter((w) => w.paid_status === "paid_card");
  const sum = (rows: { price_cents: number }[]) => rows.reduce((n, r) => n + (r.price_cents as number), 0);
  const dueBy = owedRows.map((w) => w.pay_by as string | null).filter(Boolean).sort()[0] ?? null;
  const mine = await myLeads(
    lots.map((l) => l.id),
    viewer.userId
  );
  // Lots this member has bid on (to show "outbid" on the ones they're no longer winning).
  const { data: myBidRows } = viewer.userId
    ? await supabaseAdmin.from("auction_bids").select("lot_id").eq("auction_id", auction.id).eq("bidder_id", viewer.userId)
    : { data: [] as { lot_id: string }[] };
  const bidOn = Array.from(new Set((myBidRows ?? []).map((b) => b.lot_id as string)));
  const speciesIds = Array.from(new Set(lots.map((l) => l.species_id).filter(Boolean))) as string[];
  const { data: sp } = speciesIds.length
    ? await supabaseAdmin.from("species").select("id, common_name, slug").in("id", speciesIds)
    : { data: [] as { id: string; common_name: string; slug: string }[] };
  const speciesNames = Object.fromEntries((sp ?? []).map((s) => [s.id as string, { name: s.common_name as string, slug: s.slug as string }]));

  const phase = auctionPhase(auction);
  const acceptingLots = auction.status === "draft" || (auction.status === "live" && Date.now() < Date.parse(auction.starts_at));
  const base = `/c/${club.slug}`;

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <div className="mx-auto max-w-4xl">
        <Link href={`${base}?tab=auctions`} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-400 hover:text-ocean-200">
          <ArrowLeft className="h-4 w-4" /> {club.name}
        </Link>

        <header className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wide text-ocean-400">
                {phase === "draft" ? "Draft (only officers can see this)" : phase === "soon" ? "Opens soon" : phase === "open" ? "Bidding is open" : phase === "cancelled" ? "Cancelled" : "Ended"}
              </p>
              <h1 className="mt-1 font-serif font-semibold text-2xl leading-tight text-white sm:text-3xl">{auction.title}</h1>
            </div>
            {viewer.isOfficer && (
              <Link
                href={`${base}/auctions/${auction.slug}/manage`}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-500"
              >
                <Settings className="h-4 w-4" /> Manage
              </Link>
            )}
          </div>
          <div className="mt-3 space-y-1 text-sm text-ocean-300">
            <p className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4" /> <When iso={auction.starts_at} /> to <When iso={auction.ends_at} />
            </p>
            {auction.pickup_area && (
              <p className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4" /> Pickup: {auction.pickup_area}
              </p>
            )}
            <p className="text-xs text-ocean-400">
              Bids go up by {money(auction.bid_increment_cents)}. Lots end one after another, and a bid in the last{" "}
              {Math.round(auction.extend_seconds / 60)} minutes adds {Math.round(auction.extend_seconds / 60)} more.
              Winners pay by card on this page within 48 hours, straight to the club.
            </p>
          </div>
          {auction.description && <p className="mt-3 whitespace-pre-line text-ocean-200">{auction.description}</p>}
          {auction.rules && (
            <details className="mt-3 text-sm text-ocean-300">
              <summary className="cursor-pointer text-ocean-200">Auction rules</summary>
              <p className="mt-2 whitespace-pre-line">{auction.rules}</p>
            </details>
          )}
        </header>

        {(owedRows.length > 0 || paidRows.length > 0) && (
          <div className="mt-5">
            <PayBanner
              auctionId={auction.id}
              owed={{ count: owedRows.length, total: sum(owedRows) }}
              paid={{ count: paidRows.length, total: sum(paidRows) }}
              dueBy={dueBy}
              justPaid={justPaid || (!!paidSession && paidRows.length > 0)}
            />
          </div>
        )}

        {teen && <p className="mt-5 rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4 text-sm text-ocean-200">{TEEN_AUCTIONS}</p>}

        {acceptingLots && viewer.isMember && !teen && (
          <div className="mt-5">
            <AddLot auctionId={auction.id} />
          </div>
        )}

        <div className="mt-5">
          <AuctionLive
            auctionId={auction.id}
            initialLots={lots}
            increment={auction.bid_increment_cents}
            serverNow={Date.now()}
            startsAt={auction.starts_at}
            biddingOpen={auction.status === "live"}
            canBid={viewer.isMember && !teen}
            teen={teen}
            pageUrl={`${base}/auctions/${auction.slug}`}
            signedIn={!!viewer.userId}
            userId={viewer.userId}
            myMax={mine}
            bidOn={bidOn}
            speciesNames={speciesNames}
          />
        </div>
      </div>
    </main>
  );
}
