import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ChevronRight, MapPin, Users } from "lucide-react";
import { pageTitle } from "@/lib/seo/meta";
import { shareMeta } from "@/lib/seo/share";
import { STATE_NAMES } from "@/lib/stores/places";
import {
  ADD_CLUB_PATH,
  CLUB_DIRECTORY_PUBLIC,
  canViewDirectory,
  clubsStatePath,
  finderClubs,
  myClubs,
  stateCounts,
} from "@/lib/clubs/directory";
import { CLUB_BTN } from "@/lib/clubs/ui";
import ClubFinder from "./ClubFinder";
import NearMeSwitch from "@/components/NearMeSwitch";

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  admin: "Officer",
  officer: "Officer",
};

export const metadata: Metadata = {
  title: pageTitle("Aquarium Clubs Near You, by State"),
  description:
    "Find a local aquarium club or fish society in your state. Meetings, auctions, swaps and friendly fishkeepers near you.",
  alternates: { canonical: "/clubs" },
  ...(CLUB_DIRECTORY_PUBLIC ? shareMeta({ path: "/clubs", alt: "Find an aquarium club near you" }) : { robots: { index: false, follow: false } }),
};

export default async function ClubsHome({ searchParams }: { searchParams: Promise<{ near?: string }> }) {
  const { near } = await searchParams;
  const view = await canViewDirectory();
  if (!view.ok) notFound();
  const [states, clubs, mine] = await Promise.all([
    stateCounts(),
    finderClubs(),
    view.userId ? myClubs(view.userId) : Promise.resolve([]),
  ]);
  const total = states.reduce((n, s) => n + s.count, 0);

  // Rough location from the visitor's connection (Vercel adds these), so "Near me"
  // still works when the browser won't share one.
  const h = await headers();
  const ipLat = Number(h.get("x-vercel-ip-latitude"));
  const ipLng = Number(h.get("x-vercel-ip-longitude"));
  let ipCity: string | null = h.get("x-vercel-ip-city");
  try {
    ipCity = ipCity ? decodeURIComponent(ipCity) : null;
  } catch {
    /* keep it as sent */
  }
  const approx =
    h.get("x-vercel-ip-latitude") && Number.isFinite(ipLat) && Number.isFinite(ipLng) && (ipLat !== 0 || ipLng !== 0)
      ? { lat: ipLat, lng: ipLng, city: ipCity }
      : null;

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <div className="mx-auto max-w-4xl">
        {!CLUB_DIRECTORY_PUBLIC && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            Test version. Only admins can see the club directory right now.
          </div>
        )}
        <NearMeSwitch current="clubs" />
        <h1 className="font-serif font-semibold text-3xl text-white sm:text-4xl">Aquarium clubs near you</h1>
        <p className="mt-2 max-w-2xl text-ocean-300">
          {total}{" "}local aquarium clubs and fish societies across the US. Clubs hold meetings, auctions and swaps,
          and they&apos;re the best way to meet fishkeepers near you.
        </p>

        {mine.length > 0 && (
          <section id="mine" className="mt-6 scroll-mt-28">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ocean-400">Your clubs</h2>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {mine.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={c.href}
                    className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-2 transition-colors hover:border-amber-400/60"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-white">{c.name}</span>
                      <span className="block text-xs text-ocean-400">
                        {[
                          c.status === "pending"
                            ? "Waiting for approval"
                            : c.status === "lapsed"
                              ? "Dues lapsed"
                              : ROLE_LABEL[c.role ?? ""] ?? "Member",
                          c.city && c.state ? `${c.city}, ${c.state}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-ocean-400" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-6">
          <ClubFinder clubs={clubs} stateNames={STATE_NAMES} approx={approx} autoLocate={near === "1"} />
        </div>

        <h2 className="mt-10 text-sm font-semibold uppercase tracking-wide text-ocean-400">Browse by state</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
        <section className="mt-8 flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif font-semibold text-lg text-white">Run a club that isn&apos;t listed?</h2>
            <p className="mt-0.5 text-sm text-ocean-300">Every club can have a free page here with a feed, events and leaderboards.</p>
          </div>
          <Link href={ADD_CLUB_PATH} className={`${CLUB_BTN} shrink-0`}>
            Add your club
          </Link>
        </section>
      </div>
    </main>
  );
}
