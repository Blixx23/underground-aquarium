import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, ChevronRight } from "lucide-react";
import { fitDescription, pageTitle } from "@/lib/seo/meta";
import { stateName } from "@/lib/stores/places";
import { shareMeta } from "@/lib/seo/share";
import { STATE_MIN_FACTS, clubFacts } from "@/lib/clubs/facts";
import {
  CLUBS_BASE,
  CLUB_DIRECTORY_PUBLIC,
  canViewDirectory,
  clubsInState,
  clubsStatePath,
  knownClubPath,
  validState,
  ADD_CLUB_PATH,
} from "@/lib/clubs/directory";

const site = "https://www.undergroundaquarium.com";

export async function generateMetadata({ params }: { params: Promise<{ state: string }> }): Promise<Metadata> {
  const { state } = await params;
  const code = validState(state);
  if (!code) return { title: "Aquarium clubs" };
  const clubs = await clubsInState(code);
  const name = stateName(code);
  return {
    title: pageTitle(`Aquarium Clubs in ${name} (${clubs.length})`),
    description: fitDescription(
      `${clubs.length} aquarium clubs and fish societies in ${name}: ${clubs
        .slice(0, 3)
        .map((c) => c.name)
        .join(", ")}. Find meetings, auctions and swaps near you.`
    ),
    alternates: { canonical: clubsStatePath(code) },
    ...(CLUB_DIRECTORY_PUBLIC ? shareMeta({ path: clubsStatePath(code), alt: `Aquarium clubs in ${name}` }) : {}),
    ...(CLUB_DIRECTORY_PUBLIC && clubs.filter((c) => clubFacts(c.slug)).length >= STATE_MIN_FACTS ? {} : { robots: { index: false, follow: CLUB_DIRECTORY_PUBLIC } }),
  };
}

export default async function ClubsInStatePage({ params }: { params: Promise<{ state: string }> }) {
  const view = await canViewDirectory();
  if (!view.ok) notFound();
  const { state } = await params;
  const code = validState(state);
  if (!code) notFound();
  const clubs = await clubsInState(code);
  const name = stateName(code);
  const href = (c: (typeof clubs)[number]) => (c.claimedSlug ? `/c/${c.claimedSlug}` : knownClubPath(code, c.slug));
  const withFacts = clubs.filter((c) => clubFacts(c.slug)).length;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Aquarium clubs", item: `${site}${CLUBS_BASE}` },
        { "@type": "ListItem", position: 2, name, item: `${site}${clubsStatePath(code)}` },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `Aquarium clubs in ${name}`,
      itemListElement: clubs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: `${site}${href(c)}` })),
    },
  ];

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="mx-auto max-w-3xl">
        <Link href={CLUBS_BASE} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-400 hover:text-ocean-200">
          <ArrowLeft className="h-4 w-4" /> All states
        </Link>
        <h1 className="font-serif font-semibold text-3xl text-white sm:text-4xl">Aquarium clubs in {name}</h1>
        <p className="mt-2 text-ocean-300">
          {clubs.length > 0
            ? `${clubs.length} local ${clubs.length === 1 ? "club" : "clubs"} we know of.${
                withFacts > 0 ? ` We've checked meeting details for ${withFacts} of them.` : ""
              } Tap one to see more.`
            : `We don't know of any clubs in ${name} yet.`}
        </p>
        <ul className="mt-6 space-y-2">
          {clubs.map((c) => (
            <li key={c.id}>
              <Link
                href={href(c)}
                className="flex min-h-[60px] items-center gap-3 rounded-xl border border-ocean-800/60 bg-ocean-900/40 px-4 py-3 transition-colors hover:border-emerald-500/40"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-white">
                    <span className="truncate">{c.name}</span>
                    {c.claimedSlug && <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-label="On Underground Aquarium" />}
                  </p>
                  <p className="truncate text-xs text-ocean-400">
                    {[c.city, c.focus].filter(Boolean).join(" · ")}
                  </p>
                  {/* A claimed club keeps its own details, so ours step aside. */}
                  {!c.claimedSlug && clubFacts(c.slug)?.meets && (
                    <p className="mt-0.5 text-sm text-ocean-300">{clubFacts(c.slug)?.meets}</p>
                  )}
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-ocean-500" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-ocean-300">
          Is your club missing?{" "}
          <Link href={ADD_CLUB_PATH} className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
            Add it here
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
