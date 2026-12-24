"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BadgeCheck, LocateFixed, MapPin, Search, X } from "lucide-react";
import StoreMap, { type MapPoint } from "@/components/stores/StoreMap";
import { locate } from "@/lib/geo/locate";
import { milesLabel } from "@/lib/stores/miles";
import { queryWords, score, tokenise, type Token } from "@/lib/stores/search";
import type { FinderClub } from "@/lib/clubs/directory";

/** How many clubs to list by distance before the "more in your state" group. */
const NEAREST = 12;

function milesBetween(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

type Spot = { lat: number; lng: number; label: string; state: string | null };

/**
 * Find a club the way people find a fish store: "Near me", or type a club, town or state.
 * Clubs only have a rough town, so distances are "about". Clubs with no town listed
 * still show up under their state.
 */
export default function ClubFinder({
  clubs,
  stateNames,
  approx,
  autoLocate = false,
}: {
  clubs: FinderClub[];
  /** Opened from the menu's "Clubs near me": start Near me right away. */
  autoLocate?: boolean;
  stateNames: Record<string, string>;
  approx: { lat: number; lng: number; city: string | null } | null;
}) {
  const [query, setQuery] = useState("");
  const [spot, setSpot] = useState<Spot | null>(null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [townLookup, setTownLookup] = useState<Spot | null>(null);
  const lookupFor = useRef("");

  const tokens = useMemo(() => {
    const m = new Map<string, Token[]>();
    for (const c of clubs) {
      m.set(c.id, [
        ...tokenise(c.name, "name"),
        ...tokenise([c.city ?? "", c.region, stateNames[c.region] ?? "", c.focus ?? ""].join(" "), "place"),
      ]);
    }
    return m;
  }, [clubs, stateNames]);

  const words = useMemo(() => queryWords(query), [query]);

  const matches = useMemo(() => {
    if (!words.length) return [];
    const run = (close: boolean, wordStart: boolean) =>
      clubs
        .map((c) => ({ c, s: score(words, tokens.get(c.id) ?? [], close, wordStart) }))
        .filter((x): x is { c: FinderClub; s: number } => x.s !== null)
        .sort((a, b) => a.s - b.s || a.c.name.localeCompare(b.c.name))
        .map((x) => x.c);
    // Words that start with what was typed, then letters anywhere in a word, then typos.
    const starts = run(false, true);
    if (starts.length) return starts;
    const inside = run(false, false);
    return inside.length ? inside : run(true, false);
  }, [clubs, tokens, words]);

  // No club matches what was typed: maybe it's a town ("carmichael"). Look it up and
  // show the clubs nearest to it instead of "nothing found".
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3 || matches.length) {
      setTownLookup(null);
      return;
    }
    lookupFor.current = q;
    const t = setTimeout(async () => {
      try {
        const near = spot ? `&near=${spot.lat},${spot.lng}` : "";
        const r = await fetch(`/api/stores/place?q=${encodeURIComponent(q)}${near}`);
        const j = (await r.json()) as { best: { name: string; state: string; lat: number; lng: number } | null };
        if (lookupFor.current !== q) return;
        setTownLookup(
          j.best ? { lat: j.best.lat, lng: j.best.lng, label: `${j.best.name}, ${j.best.state}`, state: j.best.state } : null
        );
      } catch {
        setTownLookup(null);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, matches.length, spot]);

  function nearestState(lat: number, lng: number): string | null {
    let best: FinderClub | null = null;
    let d = Infinity;
    for (const c of clubs) {
      if (c.lat == null || c.lng == null) continue;
      const m = milesBetween(lat, lng, c.lat, c.lng);
      if (m < d) {
        d = m;
        best = c;
      }
    }
    return best?.region ?? null;
  }

  function findMe() {
    if (locating) return;
    setNote(null);
    setQuery("");
    const useApprox = () => {
      if (approx) {
        setSpot({ lat: approx.lat, lng: approx.lng, label: approx.city ?? "your area", state: nearestState(approx.lat, approx.lng) });
        setNote("Using your rough location. Allow location in your browser for a closer match, or type your town.");
      } else {
        setNote("Couldn't get your location. Type your town or state above instead.");
      }
    };
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return useApprox();
    setLocating(true);
    locate(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setSpot({ lat, lng, label: "you", state: nearestState(lat, lng) });
        setLocating(false);
      },
      () => {
        useApprox();
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
    );
  }

  const asked = useRef(false);
  useEffect(() => {
    if (autoLocate && !asked.current) {
      asked.current = true;
      findMe();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLocate]);

  // What to list: a town someone typed, else their location, else name matches.
  const center = townLookup ?? (words.length ? null : spot);
  const nearby = useMemo(() => {
    if (!center) return null;
    const withDist = clubs
      .filter((c) => c.lat != null && c.lng != null)
      .map((c) => ({ c, d: milesBetween(center.lat, center.lng, c.lat!, c.lng!) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, NEAREST);
    const noTown = center.state ? clubs.filter((c) => c.region === center.state && (c.lat == null || c.lng == null)) : [];
    return { withDist, noTown };
  }, [center, clubs]);

  const points: MapPoint[] = useMemo(() => {
    const list = nearby ? nearby.withDist.map((x) => x.c) : words.length ? matches : clubs;
    return list
      .filter((c) => c.lat != null && c.lng != null)
      .map((c) => ({
        slug: c.slug,
        name: c.name,
        lat: c.lat!,
        lng: c.lng!,
        href: c.href,
        sub: [c.city, c.region].filter(Boolean).join(", "),
      }));
  }, [nearby, words.length, matches, clubs]);

  const searching = words.length > 0;

  return (
    <section aria-label="Find a club">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ocean-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by club, town or state"
            aria-label="Search clubs"
            className="w-full rounded-xl border border-white/10 bg-white/5 py-3 pl-12 pr-11 text-white placeholder:text-ocean-400 focus:border-emerald-500/40 focus:bg-white/10 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-ocean-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={spot && !searching ? () => setSpot(null) : findMe}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 font-medium text-white hover:bg-emerald-500 disabled:opacity-60"
          disabled={locating}
        >
          <LocateFixed className="h-4 w-4" />
          {locating ? "Locating..." : spot && !searching ? "Nearest first · clear" : "Near me"}
        </button>
      </div>
      {note && <p className="mt-2 text-sm text-ocean-300">{note}</p>}

      <div className="mt-4 overflow-hidden rounded-2xl border border-ocean-800/60">
        <StoreMap points={points} height={300} you={spot && !searching ? spot : null} fitFirst={nearby ? 6 : undefined} />
      </div>

      {nearby && center ? (
        <div className="mt-5">
          <h2 className="text-lg font-semibold text-white">
            Clubs nearest {center.label === "you" ? "you" : center.label}
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {nearby.withDist.map(({ c, d }) => (
              <ClubCard key={c.id} club={c} stateNames={stateNames} miles={d} />
            ))}
          </ul>
          {nearby.noTown.length > 0 && center.state && (
            <>
              <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-ocean-400">
                More clubs in {stateNames[center.state] ?? center.state} (town not listed)
              </h3>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {nearby.noTown.map((c) => (
                  <ClubCard key={c.id} club={c} stateNames={stateNames} />
                ))}
              </ul>
            </>
          )}
        </div>
      ) : searching ? (
        <div className="mt-5">
          {matches.length ? (
            <>
              <p className="text-sm text-ocean-400">
                {matches.length} {matches.length === 1 ? "club" : "clubs"}
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {matches.slice(0, 60).map((c) => (
                  <ClubCard key={c.id} club={c} stateNames={stateNames} />
                ))}
              </ul>
            </>
          ) : (
            <p className="text-ocean-300">
              No clubs match that yet. Try your town or state, or{" "}
              <Link href="/clubs/add" className="text-emerald-300 underline underline-offset-2 hover:text-emerald-200">
                add your club
              </Link>
              .
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
}

function ClubCard({ club, stateNames, miles }: { club: FinderClub; stateNames: Record<string, string>; miles?: number }) {
  const place = club.city ? `${club.city}, ${club.region}` : stateNames[club.region] ?? club.region;
  return (
    <li>
      <Link
        href={club.href}
        className="flex min-h-[64px] items-start justify-between gap-3 rounded-xl border border-ocean-800/60 bg-ocean-900/40 px-4 py-3 transition-colors hover:border-emerald-500/40"
      >
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 font-medium text-white">
            <span className="truncate">{club.name}</span>
            {club.claimedSlug && (
              <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-label="On Underground Aquarium" />
            )}
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-sm text-ocean-400">
            <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{place}</span>
          </span>
          {club.focus && <span className="mt-0.5 block truncate text-xs text-ocean-500">{club.focus}</span>}
        </span>
        {miles != null && (
          <span className="shrink-0 text-sm text-ocean-300">{miles < 0.3 ? milesLabel(miles) : `about ${milesLabel(miles)}`}</span>
        )}
      </Link>
    </li>
  );
}
