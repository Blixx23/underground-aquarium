import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarDays, Flag, MapPin, MessageSquare, Store, Ticket, Trophy, Users } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getNearbyStores } from "@/lib/stores/nearby";
import { milesLabel } from "@/lib/stores/miles";
import { clubPoint } from "@/lib/clubs/where";
import { checkedLabel, clubFacts } from "@/lib/clubs/facts";
import StoreMap from "@/components/stores/StoreMap";
import NotifyClub from "./NotifyClub";
import { shareMeta } from "@/lib/seo/share";
import { fitDescription, pageTitle } from "@/lib/seo/meta";
import { stateName } from "@/lib/stores/places";
import {
  CLUB_DIRECTORY_PUBLIC,
  CLUBS_BASE,
  canViewDirectory,
  clubsStatePath,
  knownClub,
  knownClubPath,
  validState,
} from "@/lib/clubs/directory";
import ClaimClub from "./ClaimClub";

const site = "https://www.undergroundaquarium.com";

type P = { params: Promise<{ state: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { state, slug } = await params;
  const code = validState(state);
  const club = code ? await knownClub(code, slug) : null;
  if (!code || !club) return { title: "Aquarium club" };
  const where = [club.city, stateName(code)].filter(Boolean).join(", ");
  const facts = clubFacts(club.slug);
  return {
    title: pageTitle(`${club.name}, ${stateName(code)}`),
    description: fitDescription(
      facts?.meets
        ? `${club.name}, ${where}. Meets: ${facts.meets} ${facts.cost ?? ""} ${facts.visitors ?? ""}`
        : `${club.name} is an aquarium club in ${where}${club.focus ? ` (${club.focus.toLowerCase()})` : ""}. Find fishkeepers near you on Underground Aquarium.`
    ),
    alternates: { canonical: knownClubPath(code, club.slug) },
    ...(CLUB_DIRECTORY_PUBLIC ? shareMeta({ path: knownClubPath(code, club.slug), alt: `${club.name}, an aquarium club in ${where}` }) : {}),
    ...(CLUB_DIRECTORY_PUBLIC && club.listed && facts ? {} : { robots: { index: false, follow: CLUB_DIRECTORY_PUBLIC } }),
  };
}

export default async function KnownClubPage({ params }: P) {
  const view = await canViewDirectory();
  if (!view.ok) notFound();
  const { state, slug } = await params;
  const code = validState(state);
  if (!code) notFound();
  const club = await knownClub(code, slug);
  if (!club) notFound();
  // Once a club claims its page, its real club page takes over.
  if (club.claimedSlug) redirect(`/c/${club.claimedSlug}`);

  const name = stateName(code);
  const where = [club.city, name].filter(Boolean).join(", ");
  const here = knownClubPath(code, club.slug);
  const facts = clubFacts(club.slug);
  const rows = facts
    ? [
        { icon: CalendarDays, label: "When", text: facts.meets },
        { icon: MapPin, label: "Where", text: facts.where },
        { icon: Ticket, label: "Cost", text: facts.cost },
        { icon: Users, label: "Visitors", text: facts.visitors },
      ].filter((r) => r.text)
    : [];
  // Tells search engines what this page is. Only confirmed details go in, and never an event
  // date: "usually the first Saturday" isn't a promise.
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Aquarium clubs", item: `${site}${CLUBS_BASE}` },
        { "@type": "ListItem", position: 2, name, item: `${site}${clubsStatePath(code)}` },
        { "@type": "ListItem", position: 3, name: club.name, item: `${site}${here}` },
      ],
    },
    ...(facts
      ? [
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: club.name,
            description: facts.about,
            areaServed: where,
            ...(facts.venue
              ? {
                  location: {
                    "@type": "Place",
                    name: facts.venue.name,
                    address: {
                      "@type": "PostalAddress",
                      ...(facts.venue.street ? { streetAddress: facts.venue.street } : {}),
                      addressLocality: facts.venue.city,
                      addressRegion: code,
                      ...(facts.venue.zip ? { postalCode: facts.venue.zip } : {}),
                      addressCountry: "US",
                    },
                  },
                }
              : {}),
          },
        ]
      : []),
  ];
  const perks = [
    { icon: MessageSquare, text: "A club feed for news, photos and meeting recaps" },
    { icon: CalendarDays, text: "Events with RSVPs and repeating monthly meetings" },
    { icon: Trophy, text: "Leaderboards for your own breeder or plant program" },
    { icon: Users, text: "Members, dues and meeting check-ins in one place" },
  ];

  // Nearby shops only. This is the club's own page, so it never shows other clubs or their events.
  const spot = clubPoint(club.city, code);
  const [watch, mine, stores] = await Promise.all([
    supabaseAdmin.from("known_club_watchers").select("user_id", { count: "exact", head: true }).eq("known_club_id", club.id),
    view.userId
      ? supabaseAdmin.from("known_club_watchers").select("user_id").eq("known_club_id", club.id).eq("user_id", view.userId).maybeSingle()
      : Promise.resolve({ data: null }),
    spot ? getNearbyStores(spot.lat, spot.lng, "00000000-0000-0000-0000-000000000000", { maxMiles: 25, limit: 4 }) : Promise.resolve([]),
  ]);
  const watchers = watch.count ?? 0;
  const CARD = "rounded-2xl border border-ocean-800/60 bg-ocean-900/40";

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="mx-auto max-w-3xl">
        <Link
          href={clubsStatePath(code)}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-400 hover:text-ocean-200"
        >
          <ArrowLeft className="h-4 w-4" /> Clubs in {name}
        </Link>

        {/* Header: a cover band and a big initial, like a club page that hasn't added photos yet. */}
        <section className={`${CARD} overflow-hidden`}>
          <div className="h-24 bg-gradient-to-br from-ocean-700 via-ocean-800 to-emerald-900/70 sm:h-32" />
          <div className="px-5 pb-5 sm:px-6">
            <div className="-mt-10 flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-ocean-950 bg-ocean-800 font-serif font-semibold text-3xl text-ocean-100 sm:-mt-12 sm:h-24 sm:w-24 sm:text-4xl">
              {club.name.slice(0, 1)}
            </div>
            <h1 className="mt-3 font-serif font-semibold text-2xl leading-tight text-white sm:text-3xl">{club.name}</h1>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ocean-300">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" /> {where}
              </span>
              {club.focus && <span>{club.focus}</span>}
              <span className="rounded-full bg-ocean-800 px-2 py-0.5 text-xs text-ocean-300">Not on Underground Aquarium yet</span>
            </div>
            {!club.listed && <p className="mt-3 text-sm text-amber-200">We&apos;re not sure this club still meets.</p>}
            <p className="mt-4 text-ocean-200">
              Want this club&apos;s news, meetings and auctions here? Tap below and we&apos;ll let you know the
              moment they join.
            </p>
            <div className="mt-4">
              <NotifyClub
                knownClubId={club.id}
                signedIn={!!view.userId}
                here={here}
                initialOn={!!mine.data}
                initialCount={watchers}
              />
            </div>
          </div>
        </section>

        {facts && (
          <section className={`${CARD} mt-5 p-5 sm:p-6`}>
            <h2 className="font-serif font-semibold text-xl text-white">Visiting the club</h2>
            <p className="mt-2 text-ocean-200">{facts.about}</p>
            <dl className="mt-4 space-y-3">
              {rows.map((r) => (
                <div key={r.label} className="flex items-start gap-3">
                  <r.icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-ocean-400">{r.label}</dt>
                    <dd className="text-ocean-100">{r.text}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs text-ocean-400">
              Checked against the club&apos;s own pages in {checkedLabel(facts)}. Plans change, so check with the club
              before you go.
            </p>
          </section>
        )}

        {spot && (
          <section className={`${CARD} mt-5 overflow-hidden`}>
            <StoreMap
              points={[{ slug: club.slug, name: club.name, lat: spot.lat, lng: spot.lng, main: true, href: here, sub: where }]}
              center={{ ...spot, zoom: 11 }}
              height={240}
            />
            {/* We only know the town, so never let the pin pass for a meeting address. */}
            <p className="px-5 py-3 text-xs text-ocean-400">
              The pin shows the general area ({where}), not the exact meeting spot.
            </p>
          </section>
        )}

        {stores.length > 0 && (
          <section className={`${CARD} mt-5 p-5`}>
            <h2 className="flex items-center gap-2 font-serif font-semibold text-lg text-white">
              <Store className="h-4 w-4 text-ocean-300" /> Fish stores nearby
            </h2>
            <ul className="mt-3 space-y-2">
              {stores.map(({ s, d }) => (
                <li key={s.id}>
                  <Link href={`/stores/${s.slug}`} className="flex items-baseline justify-between gap-3 text-sm hover:text-white">
                    <span className="min-w-0 truncate text-ocean-100">{s.name}</span>
                    <span className="shrink-0 text-xs text-ocean-400">{d < 0.3 ? milesLabel(d) : `about ${milesLabel(d)}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 sm:p-6">
          <h2 className="font-serif font-semibold text-xl text-white">Run this club? Claim this page, free.</h2>
          {watchers > 0 && (
            <p className="mt-1 text-sm text-emerald-200">
              {watchers} {watchers === 1 ? "person is" : "people are"} waiting to follow you here.
            </p>
          )}
          <ul className="mt-3 space-y-2">
            {perks.map((p) => (
              <li key={p.text} className="flex items-start gap-2 text-sm text-ocean-200">
                <p.icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /> {p.text}
              </li>
            ))}
          </ul>
          <div className="mt-5">
            <ClaimClub knownClubId={club.id} clubName={club.name} signedIn={!!view.userId} here={here} />
          </div>
        </section>

        <p className="mt-6 flex items-start gap-2 text-xs text-ocean-500">
          <Flag className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Something wrong here, or want this page taken down? Message us from the Help page and we&apos;ll fix it.
        </p>
      </div>
    </main>
  );
}
