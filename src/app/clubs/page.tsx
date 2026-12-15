import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, Users } from "lucide-react";
import { pageTitle } from "@/lib/seo/meta";
import { CLUB_DIRECTORY_PUBLIC, canViewDirectory, clubsStatePath, stateCounts } from "@/lib/clubs/directory";

export const metadata: Metadata = {
  title: pageTitle("Aquarium Clubs Near You, by State"),
  description:
    "Find a local aquarium club or fish society in your state. Meetings, auctions, swaps and friendly fishkeepers near you.",
  alternates: { canonical: "/clubs" },
  ...(CLUB_DIRECTORY_PUBLIC ? {} : { robots: { index: false, follow: false } }),
};

export default async function ClubsHome() {
  const view = await canViewDirectory();
  if (!view.ok) notFound();
  const states = await stateCounts();
  const total = states.reduce((n, s) => n + s.count, 0);

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <div className="mx-auto max-w-4xl">
        {!CLUB_DIRECTORY_PUBLIC && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Test version. Only admins can see the club directory right now.
          </div>
        )}
        <h1 className="font-display text-3xl text-white sm:text-4xl">Aquarium clubs near you</h1>
        <p className="mt-2 max-w-2xl text-ocean-300">
          {total} local aquarium clubs and fish societies across the US. Clubs hold meetings, auctions and swaps,
          and they&apos;re the best way to meet fishkeepers near you. Pick your state.
        </p>
        <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {states.map((s) => (
            <li key={s.code}>
              <Link
                href={clubsStatePath(s.code)}
                className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-ocean-800/60 bg-ocean-900/40 px-4 text-white transition-colors hover:border-emerald-500/40"
              >
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-emerald-300" /> {s.name}
                </span>
                <span className="inline-flex items-center gap-1 text-sm text-ocean-400">
                  <Users className="h-3.5 w-3.5" /> {s.count}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-8 text-sm text-ocean-400">
          Run a club that isn&apos;t listed? Every club can have a free page here with a feed, events and
          leaderboards.
        </p>
      </div>
    </main>
  );
}
