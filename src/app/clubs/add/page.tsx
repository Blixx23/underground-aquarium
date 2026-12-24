import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CLUB_DIRECTORY_PUBLIC, CLUBS_BASE, canViewDirectory } from "@/lib/clubs/directory";
import { STATE_NAMES } from "@/lib/stores/places";
import { CLUB_CARD } from "@/lib/clubs/ui";
import AddClub from "./AddClub";

export const metadata: Metadata = {
  title: "Add your aquarium club",
  description: "Give your aquarium club a free page with a feed, events, members and dues.",
  alternates: { canonical: "/clubs/add" },
  ...(CLUB_DIRECTORY_PUBLIC ? {} : { robots: { index: false, follow: false } }),
};

/** For clubs that aren't on our list. Same rules as claiming one that is. */
export default async function AddClubPage() {
  const view = await canViewDirectory();
  if (!view.ok) notFound();
  const states = Object.entries(STATE_NAMES)
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <div className="mx-auto max-w-xl">
        <Link href={CLUBS_BASE} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-400 hover:text-ocean-200">
          <ArrowLeft className="h-4 w-4" /> All clubs
        </Link>
        <h1 className="font-serif font-semibold text-3xl text-white sm:text-4xl">Add your club</h1>
        <p className="mt-2 text-ocean-300">
          Free for any aquarium club. You get a page with a feed, meetings, members and dues, and you can start using it
          right away.
        </p>
        <section className={`${CLUB_CARD} mt-6 p-5 sm:p-6`}>
          <AddClub states={states} signedIn={!!view.userId} />
        </section>
      </div>
    </main>
  );
}
