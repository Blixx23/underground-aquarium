import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarClock, MapPin, Settings } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canSeeClubSite, getClubViewer, readFeatures } from "@/lib/clubs/site";
import { auctionPhase, loadAuction, loadLots, money, myLeads } from "@/lib/auctions/core";
import AuctionLive from "./AuctionLive";
import AddLot from "./AddLot";
import When from "./When";

type P = { params: Promise<{ slug: string; auction: string }> };

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AuctionPage({ params }: P) {
  const { slug, auction: auctionSlug } = await params;
  const { data: club } = await supabaseAdmin.from("clubs").select("id, name, slug, features").eq("slug", slug).maybeSingle();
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

  const lots = await loadLots(auction.id);
  const mine = await myLeads(
    lots.map((l) => l.id),
    viewer.userId
  );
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
              <h1 className="mt-1 font-display text-2xl leading-tight text-white sm:text-3xl">{auction.title}</h1>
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
              Pay {auction.cards_enabled ? "by card or " : ""}at the club.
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

        {acceptingLots && viewer.isMember && (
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
            canBid={viewer.isMember}
            signedIn={!!viewer.userId}
            userId={viewer.userId}
            myMax={mine}
            speciesNames={speciesNames}
          />
        </div>
      </div>
    </main>
  );
}
