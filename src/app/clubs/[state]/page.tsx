import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, ChevronRight } from "lucide-react";
import { fitDescription, pageTitle } from "@/lib/seo/meta";
import { stateName } from "@/lib/stores/places";
import {
  CLUBS_BASE,
  CLUB_DIRECTORY_PUBLIC,
  canViewDirectory,
  clubsInState,
  clubsStatePath,
  knownClubPath,
  validState,
} from "@/lib/clubs/directory";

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
    ...(CLUB_DIRECTORY_PUBLIC && clubs.length > 0 ? {} : { robots: { index: false, follow: false } }),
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

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <div className="mx-auto max-w-3xl">
        <Link href={CLUBS_BASE} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-400 hover:text-ocean-200">
          <ArrowLeft className="h-4 w-4" /> All states
        </Link>
        <h1 className="font-serif font-semibold text-3xl text-white sm:text-4xl">Aquarium clubs in {name}</h1>
        <p className="mt-2 text-ocean-300">
          {clubs.length > 0
            ? `${clubs.length} local ${clubs.length === 1 ? "club" : "clubs"} we know of. Tap one to see more.`
            : `We don't know of any clubs in ${name} yet.`}
        </p>
        <ul className="mt-6 space-y-2">
          {clubs.map((c) => (
            <li key={c.id}>
              <Link
                href={c.claimedSlug ? `/c/${c.claimedSlug}` : knownClubPath(code, c.slug)}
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
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-ocean-500" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
