import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, CalendarDays, Flag, MapPin, MessageSquare, Trophy, Users } from "lucide-react";
import { fitDescription, pageTitle } from "@/lib/seo/meta";
import { stateName } from "@/lib/stores/places";
import {
  CLUB_DIRECTORY_PUBLIC,
  canViewDirectory,
  clubsStatePath,
  knownClub,
  knownClubPath,
  validState,
} from "@/lib/clubs/directory";
import ClaimClub from "./ClaimClub";

type P = { params: Promise<{ state: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { state, slug } = await params;
  const code = validState(state);
  const club = code ? await knownClub(code, slug) : null;
  if (!code || !club) return { title: "Aquarium club" };
  const where = [club.city, stateName(code)].filter(Boolean).join(", ");
  return {
    title: pageTitle(`${club.name}, ${stateName(code)}`),
    description: fitDescription(
      `${club.name} is an aquarium club in ${where}${club.focus ? ` (${club.focus.toLowerCase()})` : ""}. Find meetings, auctions and fishkeepers near you on Underground Aquarium.`
    ),
    alternates: { canonical: knownClubPath(code, club.slug) },
    ...(CLUB_DIRECTORY_PUBLIC && club.listed ? {} : { robots: { index: false, follow: false } }),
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
  const perks = [
    { icon: MessageSquare, text: "A club feed for news, photos and meeting recaps" },
    { icon: CalendarDays, text: "Events with RSVPs and repeating monthly meetings" },
    { icon: Trophy, text: "Leaderboards for your own breeder or plant program" },
    { icon: Users, text: "Members, dues and meeting check-ins in one place" },
  ];

  return (
    <main className="min-h-screen px-4 pb-28 pt-24 sm:px-6 sm:pb-20 sm:pt-28">
      <div className="mx-auto max-w-2xl">
        <Link
          href={clubsStatePath(code)}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-400 hover:text-ocean-200"
        >
          <ArrowLeft className="h-4 w-4" /> Clubs in {name}
        </Link>

        <section className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-5 sm:p-6">
          <p className="text-xs uppercase tracking-wide text-ocean-400">Aquarium club</p>
          <h1 className="mt-1 font-display text-2xl leading-tight text-white sm:text-3xl">{club.name}</h1>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ocean-300">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4" /> {where}
            </span>
            {club.focus && <span>{club.focus}</span>}
          </div>
          {!club.listed && (
            <p className="mt-3 text-sm text-amber-200">We&apos;re not sure this club still meets.</p>
          )}
          <p className="mt-4 text-ocean-200">
            This club hasn&apos;t set up its page on Underground Aquarium yet. If you&apos;re a member, ask your
            officers to claim it so you can follow the club&apos;s news, meetings and auctions here.
          </p>
        </section>

        <section className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5 sm:p-6">
          <h2 className="font-display text-xl text-white">Run this club? Claim this page, free.</h2>
          <ul className="mt-3 space-y-2">
            {perks.map((p) => (
              <li key={p.text} className="flex items-start gap-2 text-sm text-ocean-200">
                <p.icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /> {p.text}
              </li>
            ))}
          </ul>
          <div className="mt-5">
            <ClaimClub knownClubId={club.id} clubName={club.name} signedIn={!!view.userId} here={knownClubPath(code, club.slug)} />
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
