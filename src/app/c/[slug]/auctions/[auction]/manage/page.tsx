import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canSeeClubSite, getClubViewer, readFeatures } from "@/lib/clubs/site";
import { loadAuction, money } from "@/lib/auctions/core";
import ManageAuction, { type ManageLot, type SellerTotal } from "./ManageAuction";

export const metadata: Metadata = { title: "Manage auction", robots: { index: false, follow: false } };

export default async function ManageAuctionPage({ params }: { params: Promise<{ slug: string; auction: string }> }) {
  const { slug, auction: auctionSlug } = await params;
  const { data: club } = await supabaseAdmin.from("clubs").select("id, name, slug, features").eq("slug", slug).maybeSingle();
  if (!club) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const viewer = await getClubViewer(club.id, user?.id ?? null);
  if (!canSeeClubSite(readFeatures(club.features), viewer)) redirect("/society");
  if (!viewer.isOfficer) redirect(`/c/${club.slug}`);
  const auction = await loadAuction(club.id, auctionSlug);
  if (!auction) notFound();

  const [{ data: lots }, { data: results }] = await Promise.all([
    supabaseAdmin
      .from("auction_lots")
      .select("id, lot_number, title, seller_id, bid_count, current_bid_cents, starting_bid_cents, status")
      .eq("auction_id", auction.id)
      .order("lot_number"),
    supabaseAdmin.from("auction_results").select("lot_id, winner_id, price_cents, paid_status, pay_by").eq("auction_id", auction.id),
  ]);
  const ids = new Set<string>();
  for (const l of lots ?? []) if (l.seller_id) ids.add(l.seller_id as string);
  for (const r of results ?? []) if (r.winner_id) ids.add(r.winner_id as string);
  const { data: people } = ids.size
    ? await supabaseAdmin.from("profiles").select("id, full_name, username").in("id", Array.from(ids))
    : { data: [] as { id: string; full_name: string | null; username: string | null }[] };
  const name = (id: string | null) => {
    const p = (people ?? []).find((x) => x.id === id);
    return (p?.full_name || p?.username || "Member") as string;
  };
  const res = new Map((results ?? []).map((r) => [r.lot_id as string, r]));

  const manageLots: ManageLot[] = (lots ?? []).map((l) => {
    const r = res.get(l.id as string);
    return {
      id: l.id as string,
      number: l.lot_number as number,
      title: l.title as string,
      seller: l.seller_id ? name(l.seller_id as string) : "Member",
      bids: l.bid_count as number,
      price: (l.bid_count as number) > 0 ? (l.current_bid_cents as number) : (l.starting_bid_cents as number),
      status: l.status as ManageLot["status"],
      winner: r?.winner_id ? name(r.winner_id as string) : null,
      paid: (r?.paid_status as ManageLot["paid"]) ?? null,
      payBy: (r?.pay_by as string | null) ?? null,
    };
  });

  // What each seller is owed from lots paid at the club (the club settles up its own way).
  const totals = new Map<string, SellerTotal>();
  for (const l of manageLots) {
    if (l.status !== "sold" || l.paid === "void") continue;
    const t = totals.get(l.seller) ?? { seller: l.seller, sold: 0, total: 0 };
    t.sold += 1;
    t.total += l.price;
    totals.set(l.seller, t);
  }
  const soldTotal = manageLots.filter((l) => l.status === "sold" && l.paid !== "void").reduce((n, l) => n + l.price, 0);

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <div className="mx-auto max-w-4xl">
        <Link href={`/c/${club.slug}/auctions/${auction.slug}`} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-400 hover:text-ocean-200">
          <ArrowLeft className="h-4 w-4" /> Back to the auction
        </Link>
        <h1 className="font-serif font-semibold text-2xl text-white sm:text-3xl">Manage: {auction.title}</h1>
        <p className="mt-1 text-sm text-ocean-400">
          {manageLots.filter((l) => l.status !== "withdrawn").length} lots · {manageLots.filter((l) => l.status === "sold").length} sold ·{" "}
          {money(soldTotal)} in sales
        </p>
        <ManageAuction auction={auction} lots={manageLots} sellerTotals={[...totals.values()].sort((a, b) => b.total - a.total)} />
      </div>
    </main>
  );
}
