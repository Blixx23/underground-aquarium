import type { Metadata } from "next";
import CardPhoto from "@/components/marketplace/CardPhoto";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  MapPin,
  Eye,
  Clock,
  Mail,
  Phone,
  MessageCircle,
  Pencil,
  ChevronRight,
  Fish,
} from "lucide-react";
import { formatPhone } from "@/lib/phone";
import ListingContact from "@/components/marketplace/ListingContact";
import MarkSoldButton from "@/components/marketplace/MarkSoldButton";
import { memberRatings } from "@/lib/deals/reviews";
import { RatingBadge } from "@/components/reviews/Stars";
import SoldNotice from "@/components/marketplace/SoldNotice";
import ShareListing from "@/components/marketplace/ShareListing";
import SaveListingButton from "@/components/marketplace/SaveListingButton";
import { speciesForAd } from "@/lib/marketplace/speciesAds";
import { shareCardUrl } from "@/lib/seo/share";
import { createClient } from "@/lib/supabase/server";
import { supabasePublic } from "@/lib/supabase/public";
import { isTeen } from "@/lib/age/server";
import TeenNotice from "@/components/TeenNotice";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { categoryLabel } from "@/lib/marketplace/categories";
import {
  formatPrice,
  conditionLabel,
  timeAgo,
  LISTING_COLUMNS,
  listingHref,
  type Listing,
} from "@/lib/marketplace/listings";
import {
  breadcrumbJsonLd,
  ldJson,
  listingProductJsonLd,
  listingSeoDescription,
  listingSeoTitle,
} from "@/lib/marketplace/seo";
import ListingGallery from "@/components/marketplace/ListingGallery";
import { thumb } from "@/lib/images/thumb";
import ReportButton from "@/components/ReportButton";
import SocietySeal from "@/components/society/SocietySeal";
import FeaturedShopCard from "@/components/stores/FeaturedShopCard";
import { Fragment } from "react";
import { MESSAGING_ENABLED, MY_LISTINGS_ENABLED } from "@/lib/config";
import { tidyCity, cityState } from "@/lib/marketplace/place";
import GoogleButton from "@/components/auth/GoogleButton";
import AppleButton from "@/components/auth/AppleButton";
import { POST_AD_PATH } from "@/lib/config";

type ListingRow = {
  id: string;
  user_id: string;
  slug: string;
  title: string;
  description: string | null;
  category: string;
  price_cents: number | null;
  is_free: boolean;
  is_wanted: boolean;
  condition: string | null;
  city: string | null;
  images: string[] | null;
  state_code: string;
  region_slug: string;
  status: string;
  views: number;
  bumped_at: string;
  created_at: string;
  expires_at: string;
  allow_messages: boolean;
  show_email: boolean;
  contact_email: string | null;
  contact_phone: string | null;
};

const DETAIL_COLUMNS = `${LISTING_COLUMNS}, user_id, status, expires_at, allow_messages, show_email`;

/** The few public bits of a sold ad, read with the server key. Null unless it's sold. */
async function soldAd(slug: string) {
  const { data } = await supabaseAdmin
    .from("listings")
    .select("title, images, is_wanted, state_code, region_slug, status")
    .eq("slug", slug)
    .maybeSingle();
  const d = data as { title: string; images: string[] | null; is_wanted: boolean; state_code: string | null; region_slug: string | null; status: string } | null;
  if (!d || d.status !== "sold") return null;
  return { title: d.title, image: d.images?.[0] ?? null, isWanted: d.is_wanted, stateCode: d.state_code, regionSlug: d.region_slug };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  // Session-aware, like the page: an owner can still open their own draft
  // or sold ad, everyone else gets a real 404. Deciding here, before the page
  // streams, is what gives search engines a true 404 instead of a soft one.
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select(`${LISTING_COLUMNS}, expires_at, status`)
    .eq("slug", slug)
    .maybeSingle();

  if (!data) {
    const sold = await soldAd(slug);
    if (sold) return { title: `Sold: ${sold.title}`, robots: { index: false, follow: false } };
    notFound();
  }

  const l = data as unknown as Listing & { expires_at: string | null; status: string };
  if (l.status !== "active") return { title: l.title, robots: { index: false, follow: false } };
  const { data: regionRow } = await supabasePublic
    .from("market_regions")
    .select("name")
    .eq("state_code", l.state_code)
    .eq("slug", l.region_slug)
    .maybeSingle();
  const regionName = (regionRow?.name as string | undefined) ?? null;

  const title = listingSeoTitle(l, regionName);
  const description = listingSeoDescription(l, regionName);

  return {
    title,
    description,
    alternates: { canonical: `/listing/${slug}` },
    openGraph: {
      title,
      description,
      url: `/listing/${slug}`,
      type: "website",
      // Our card: the ad's photo, price and area, branded, so a shared link sells the ad and the site.
      images: [{ url: shareCardUrl(`/listing/${slug}`), width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [shareCardUrl(`/listing/${slug}`)],
    },
  };
}

export default async function ListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ posted?: string }>;
}) {
  const { slug } = await params;
  // Set right after posting, so the seller sees the share box first.
  const justPosted = (await searchParams).posted === "1";

  // Session-aware on purpose: RLS lets an owner see their own draft or
  // expired listing here, while everyone else only sees live ones.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data } = await supabase
    .from("listings")
    .select(DETAIL_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();

  if (!data) {
    // A sold ad the database hides from this visitor: show "sold" instead of a 404,
    // since saved ads and "Sold" notifications link here.
    const sold = await soldAd(slug);
    if (sold) return <SoldNotice {...sold} />;
    notFound();
  }
  // Contact info lives in its own private table that the public can't read.
  // The server key reads it here, and the page below decides who sees it
  // (the owner, or signed-in members after a tap; never signed-out visitors).
  const { data: contact } = await supabaseAdmin
    .from("listing_contacts")
    .select("contact_email, contact_phone")
    .eq("listing_id", (data as { id: string }).id)
    .maybeSingle();
  const listing = {
    ...(data as object),
    contact_email: contact?.contact_email ?? null,
    contact_phone: contact?.contact_phone ?? null,
  } as unknown as ListingRow;

  const isOwner = !!user && user.id === listing.user_id;
  // Under 18: Classifieds are read-only, so no seller contact or "Message seller".
  const teen = await isTeen(user?.id);
  // Has this member saved the ad (the heart)?
  const isSaved =
    !!user && !isOwner
      ? !!(
          await supabase
            .from("listing_saves")
            .select("listing_id")
            .eq("user_id", user.id)
            .eq("listing_id", listing.id)
            .maybeSingle()
        ).data
      : false;
  if (listing.status === "sold" && !isOwner) {
    return (
      <SoldNotice
        title={listing.title}
        image={listing.images?.[0] ?? null}
        isWanted={listing.is_wanted}
        stateCode={listing.state_code}
        regionSlug={listing.region_slug}
      />
    );
  }
  if (listing.status !== "active" && !isOwner) notFound();

  const nowIso = new Date().toISOString();
  const [{ data: sellerData }, { data: regionData }, { data: sealData }, { data: nearbyData }, { data: stateData }, ratings] = await Promise.all([
    supabasePublic
      .from("profiles")
      .select("username, full_name")
      .eq("id", listing.user_id)
      .maybeSingle(),
    supabasePublic
      .from("market_regions")
      .select("name, state_name, lat, lng")
      .eq("state_code", listing.state_code)
      .eq("slug", listing.region_slug)
      .maybeSingle(),
    supabasePublic.rpc("society_members_among", { p_users: [listing.user_id] }),
    // More of the same nearby: the best internal links a listing can have.
    supabasePublic
      .from("listings")
      .select(LISTING_COLUMNS)
      .eq("state_code", listing.state_code)
      .eq("region_slug", listing.region_slug)
      .eq("status", "active")
      .gt("expires_at", nowIso)
      .neq("id", listing.id)
      .order("bumped_at", { ascending: false })
      .limit(12),
    supabasePublic
      .from("listings")
      .select(LISTING_COLUMNS)
      .eq("state_code", listing.state_code)
      .eq("category", listing.category)
      .eq("status", "active")
      .gt("expires_at", nowIso)
      .neq("id", listing.id)
      .order("bumped_at", { ascending: false })
      .limit(6),
    memberRatings([listing.user_id]),
  ]);
  const sellerIsSociety = Array.isArray(sealData) && sealData.length > 0;

  const seller = sellerData as { username: string | null; full_name: string | null } | null;
  const region = regionData as { name: string; state_name: string; lat: number | null; lng: number | null } | null;

  const images = listing.images ?? [];
  // Older ads could say "New" for live fish; don't show that on livestock or plants.
  const live = String(listing.category ?? "").startsWith("livestock-") || listing.category === "plants";
  const condition = live ? null : conditionLabel(listing.condition);
  const regionUrl = `/marketplace/${listing.state_code.toLowerCase()}/${listing.region_slug}`;
  // "green bay · Green Bay" reads as a typo, so skip the city when it matches the area.
  const areaName = region?.name ?? listing.region_slug;
  const cityText = tidyCity(listing.city);
  const locationLine =
    cityText && cityText.toLowerCase() !== areaName.toLowerCase() ? `${cityText} · ${areaName}` : areaName;
  const sellerName = seller?.full_name?.trim() || seller?.username || "A hobbyist";
  // The species this ad is about, for its care-guide link. A failed lookup just hides the link.
  const careGuide = await speciesForAd(listing).catch(() => null);
  const shareLabel = listing.is_wanted ? "Wanted" : listing.is_free ? "Free" : formatPrice(listing.price_cents);
  const sharePlace = `${cityText ? `${cityText}, ` : region?.name ? `${region.name}, ` : ""}${listing.state_code}`;

  // Same category nearby first, then anything nearby, then same category in the state.
  const nearby = (nearbyData ?? []) as unknown as Listing[];
  const sameState = (stateData ?? []) as unknown as Listing[];
  const seen = new Set<string>();
  const related: Listing[] = [];
  for (const l of [
    ...nearby.filter((n) => n.category === listing.category),
    ...nearby,
    ...sameState,
  ]) {
    if (related.length >= 6 || seen.has(l.id)) continue;
    seen.add(l.id);
    related.push(l);
  }

  const stateUrl = `/marketplace/${listing.state_code.toLowerCase()}`;
  const crumbs = [
    { name: "Marketplace", path: "/marketplace" },
    { name: region?.state_name ?? listing.state_code.toUpperCase(), path: stateUrl },
    ...(region ? [{ name: region.name, path: regionUrl }] : []),
    { name: listing.title, path: `/listing/${listing.slug}` },
  ];
  const productLd =
    listing.status === "active" ? listingProductJsonLd(listing, region?.name ?? null) : null;

  // The three ways a buyer can reach this poster, worked out once so the
  // owner preview and the buyer view can never disagree.
  const messagingOn = MESSAGING_ENABLED;
  const emailShown = listing.show_email && !!listing.contact_email;
  const canBeContacted =
    messagingOn || emailShown || !!listing.contact_phone;

  return (
    <main className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-5xl mx-auto">
        {productLd && (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(productLd) }} />
        )}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbJsonLd(crumbs)) }} />

        <nav aria-label="Breadcrumb" className="mb-8">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-ocean-500">
            <li>
              <Link href={regionUrl} className="inline-flex items-center gap-1.5 text-ocean-400 hover:text-white transition-colors sm:hidden">
                <ArrowLeft className="w-4 h-4" />
                {region ? region.name : "Marketplace"}
              </Link>
            </li>
            {crumbs.slice(0, -1).map((c, i) => (
              <li key={c.path} className="hidden sm:inline-flex items-center gap-1.5">
                {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-ocean-700" />}
                <Link href={c.path} className="text-ocean-400 hover:text-white transition-colors">
                  {c.name}
                </Link>
              </li>
            ))}
          </ol>
        </nav>

        {isOwner && listing.status !== "active" && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-5 py-4 mb-8">
            <p className="text-sm text-amber-200">
              This listing is <strong>{listing.status}</strong>, so only you can
              see it. Publish it from My Listings to put it in front of buyers.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-10">
          {/* Photos */}
          <div className="lg:col-span-3">
            <ListingGallery
              listingId={listing.id}
              images={images}
              title={listing.title}
              category={listing.is_wanted ? "wanted" : listing.category}
              countView={!isOwner && listing.status === "active"}
            />
          </div>

          {/* Details */}
          <div className="lg:col-span-2">
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <span className="text-[11px] font-medium uppercase tracking-wide text-ocean-200 bg-ocean-900/70 border border-ocean-800/60 rounded-full px-3 py-1">
                {categoryLabel(listing.category)}
              </span>
              {listing.is_wanted && (
                <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-300 bg-sky-500/15 border border-sky-500/30 rounded-full px-3 py-1">
                  Wanted
                </span>
              )}
              {!listing.is_wanted && listing.is_free && (
                <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-full px-3 py-1">
                  Free
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl text-white leading-tight mb-3 break-words">
              {listing.title}
            </h1>

            {!listing.is_wanted && (
              <p className={`mb-6 font-semibold text-ocean-100 ${listing.price_cents ? "text-3xl" : "text-xl"}`}>
                {formatPrice(listing.price_cents)}
              </p>
            )}

            <div className="space-y-2.5 text-sm text-ocean-400 mb-7">
              <p className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-ocean-600" />
                <Link href={regionUrl} className="hover:text-white transition-colors">
                  {locationLine}
                </Link>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-ocean-600" />
                Posted {timeAgo(listing.created_at)}
              </p>
              {careGuide && (
                <p className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  <Link href={`/species/${careGuide.slug}`} className="text-emerald-300 hover:text-emerald-200 transition-colors">
                    {careGuide.common_name} care guide
                  </Link>
                </p>
              )}
              {listing.views > 0 && (
                <p className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-ocean-600" />
                  {listing.views} {listing.views === 1 ? "view" : "views"}
                </p>
              )}
              {condition && (
                <p className="text-ocean-400">
                  <span className="text-ocean-600">Condition:</span> {condition}
                </p>
              )}
            </div>

            {/* Details right under the price and location, before the contact box,
                so people read the ad before they're asked to message about it. */}
            {listing.description && (
              <section className="mb-7">
                <h2 className="font-display text-xl text-white mb-3">Details</h2>
                <p className="text-ocean-300 leading-relaxed whitespace-pre-wrap break-words">
                  {listing.description}
                </p>
              </section>
            )}

            {/* Contact */}
            <div className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-5 mb-6">
              <p className="text-sm text-ocean-300 mb-1">
                Posted by{" "}
                {seller?.username ? (
                  <Link
                    href={`/u/${seller.username}`}
                    className={`transition-colors ${
                      "text-white hover:text-ocean-200"
                    }`}
                  >
                    {sellerName}
                  </Link>
                ) : (
                  <span className="text-white">{sellerName}</span>
                )}
                {sellerIsSociety && (
                  <span
                    title="Underground Aquarium Society member"
                    className="ml-1.5 inline-flex translate-y-[3px] items-center"
                  >
                    <SocietySeal size={16} className="h-4 w-4" />
                  </span>
                )}
                <RatingBadge rating={ratings.get(listing.user_id)} username={seller?.username} className="ml-2 align-middle" />
              </p>

              {isOwner ? (
                <>
                  {/* You can't message yourself, so say plainly how buyers
                      will be reaching you instead. */}
                  <div className="mt-4 rounded-xl border border-ocean-800/60 bg-ocean-950/50 p-4">
                    <p className="text-ocean-100 mb-1">This is your listing.</p>
                    <p className="text-sm text-ocean-400">
                      Buyers contact you by messaging you here, and it lands in
                      your inbox.
                    </p>

                    {(emailShown || listing.contact_phone) && (
                      <>
                        <p className="mt-4 text-xs text-ocean-500">
                          You also chose to show:
                        </p>
                        <ul className="mt-2 space-y-2 text-sm">
                          {emailShown && (
                            <li className="flex items-center gap-2 text-ocean-200">
                              <Mail className="w-4 h-4 shrink-0 text-ocean-500" />
                              <span className="break-all">
                                {listing.contact_email}
                              </span>
                            </li>
                          )}
                          {listing.contact_phone && (
                            <li className="flex items-center gap-2 text-ocean-200">
                              <Phone className="w-4 h-4 shrink-0 text-ocean-500" />
                              {formatPhone(listing.contact_phone)}
                            </li>
                          )}
                        </ul>
                      </>
                    )}
                  </div>

                  {listing.status === "active" && (
                    <ShareListing
                      path={`/listing/${listing.slug}`}
                      title={listing.title}
                      priceLabel={shareLabel}
                      place={sharePlace}
                      isOwner
                      justPosted={justPosted}
                    />
                  )}

                  {listing.status === "active" && (
                    <MarkSoldButton listingId={listing.id} isWanted={listing.is_wanted} />
                  )}

                  {MY_LISTINGS_ENABLED ? (
                    <Link
                      href="/my/listings"
                      className="mt-3 inline-flex items-center justify-center gap-2 w-full px-5 py-3 rounded-xl border border-ocean-700/60 text-ocean-200 hover:text-white hover:border-ocean-600 transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                      Manage this listing
                    </Link>
                  ) : (
                    <p className="mt-3 inline-flex items-center gap-2 text-sm text-ocean-500">
                      <Pencil className="w-4 h-4" />
                      This is your listing.
                    </p>
                  )}
                </>
              ) : (
                <>
                  {teen && <TeenNotice className="mt-4" />}
                  {messagingOn && !teen && (
                    <Link
                      href={`/messages/new?listing=${listing.slug}`}
                      className="mt-4 inline-flex items-center justify-center gap-2 w-full px-5 py-3 rounded-xl bg-ocean-600 hover:bg-ocean-500 text-white font-medium transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Message {seller ? sellerName.split(" ")[0] : "the seller"}
                    </Link>
                  )}

                  {!teen && (emailShown || listing.contact_phone) &&
                    (user ? (
                      <ListingContact
                        email={emailShown ? listing.contact_email : null}
                        phone={listing.contact_phone}
                        title={listing.title}
                      />
                    ) : (
                      // Signed-out visitors (and bots) never get the email or phone in the page.
                      <div className="mt-4 text-sm text-ocean-400">
                        <Link
                          href={`/login?next=${encodeURIComponent(`/listing/${listing.slug}`)}`}
                          className="font-medium text-emerald-300 hover:text-emerald-200"
                        >
                          Sign in
                        </Link>{" "}
                        to see this seller&apos;s {emailShown && listing.contact_phone ? "email and phone" : emailShown ? "email" : "phone number"}.
                        {/* One tap instead of a trip to the sign-in page. */}
                        <div className="mt-3 max-w-xs">
                          <div className="flex flex-col gap-2">
                            <AppleButton next={`/listing/${listing.slug}`} />
                            <GoogleButton next={`/listing/${listing.slug}`} />
                          </div>
                        </div>
                      </div>
                    ))}

                  {!canBeContacted && !teen && (
                      <p className="mt-4 text-sm text-ocean-500">
                        This poster didn&apos;t leave a way to contact them.
                      </p>
                    )}

                  {listing.status === "active" && (
                    <SaveListingButton
                      listingId={listing.id}
                      initialSaved={isSaved}
                      signedIn={!!user}
                      path={`/listing/${listing.slug}`}
                    />
                  )}

                  <ShareListing
                    path={`/listing/${listing.slug}`}
                    title={listing.title}
                    priceLabel={shareLabel}
                    place={sharePlace}
                    isOwner={false}
                  />
                </>
              )}
            </div>

            {user && !isOwner && (
              <p className="mb-4 text-sm text-ocean-300">
                Got extra fry, trimmings or gear?{" "}
                <Link href={POST_AD_PATH} className="font-medium text-emerald-300 hover:text-emerald-200">
                  Post a free ad
                </Link>{" "}
                in a minute.
              </p>
            )}

            <p className="text-xs text-ocean-600 leading-relaxed">
              Underground Aquarium doesn&apos;t handle payment or shipping for
              classified ads. Meet somewhere public, inspect livestock before you
              pay, and never wire money to someone you haven&apos;t met. If you both decide to ship, check their
              reviews first. See the{" "}
              <Link href="/rules" className="underline hover:text-ocean-300">
                listing rules
              </Link>
              .
            </p>


            {!isOwner && (
              <ReportButton
                targetType="listing"
                targetId={listing.id}
                targetLabel={listing.title}
                targetUrl={`/listing/${listing.slug}`}
                className="mt-5"
              />
            )}
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-14 pt-8 border-t border-ocean-900/70">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
              <h2 className="font-display text-xl text-white">
                More {categoryLabel(listing.category).toLowerCase()} near {region?.name ?? "you"}
              </h2>
              <Link href={regionUrl} className="text-sm text-ocean-400 hover:text-white transition-colors">
                See all in {region?.name ?? "this area"} →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {related.map((r, i) => (
                <Fragment key={r.id}>
                <Link
                  href={listingHref(r.slug)}
                  className="group block overflow-hidden rounded-xl border border-ocean-800/60 bg-ocean-900/50 hover:border-ocean-600/70 transition-colors"
                >
                  <div className="relative aspect-[4/3] bg-gradient-to-br from-ocean-800 to-ocean-950 flex items-center justify-center overflow-hidden">
                    {r.images?.[0] ? (
                      <CardPhoto
                        src={thumb(r.images[0], 384)}
                        alt={r.title}
                        className="group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <Fish className="w-8 h-8 text-ocean-700" />
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-sm text-white leading-snug line-clamp-2">{r.title}</p>
                    <p className="mt-1 text-xs text-ocean-400">
                      {r.is_wanted ? "Wanted" : formatPrice(r.price_cents)}
                      {r.city ? ` · ${cityState(r.city, r.state_code)}` : ""}
                    </p>
                  </div>
                </Link>
                </Fragment>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
