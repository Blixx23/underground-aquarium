import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { STATE_NAMES, stateName } from "@/lib/stores/places";
import { SOCIETY_SLUG } from "@/lib/config";
import { clubPoint } from "@/lib/clubs/where";

/**
 * The club directory: our list of US aquarium clubs, each with an "Unclaimed" page an officer
 * can claim. Part of the hidden club build: see the switch in ./flags.
 */
import { CLUB_DIRECTORY_PUBLIC } from "@/lib/clubs/flags";
export { CLUB_DIRECTORY_PUBLIC };

export const CLUBS_BASE = "/clubs";
export const ADD_CLUB_PATH = "/clubs/add";
export const clubsStatePath = (code: string) => `${CLUBS_BASE}/${code.toLowerCase()}`;
export const knownClubPath = (code: string, slug: string) => `${clubsStatePath(code)}/${slug}`;
/** How many clubs one account can claim (admins: no limit). */
export const MAX_CLAIMS_PER_USER = 3;

export type KnownClub = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  region: string;
  focus: string | null;
  listed: boolean;
  claimedSlug: string | null;
};

/** May this visitor see the directory right now? */
export async function canViewDirectory(): Promise<{ ok: boolean; userId: string | null; isAdmin: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  let isAdmin = false;
  if (user) {
    const { data } = await supabaseAdmin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    isAdmin = !!data?.is_admin;
  }
  return { ok: CLUB_DIRECTORY_PUBLIC || isAdmin, userId: user?.id ?? null, isAdmin };
}

export function validState(param: string): string | null {
  const code = param.toUpperCase();
  return STATE_NAMES[code] ? code : null;
}

type Row = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  region: string | null;
  focus: string | null;
  listed: boolean;
  claimed_club_id: string | null;
};

async function claimedSlugs(rows: Row[]): Promise<Map<string, string>> {
  const ids = rows.map((r) => r.claimed_club_id).filter(Boolean) as string[];
  if (!ids.length) return new Map();
  const { data } = await supabaseAdmin.from("clubs").select("id, slug").in("id", ids);
  return new Map((data ?? []).map((c) => [c.id as string, c.slug as string]));
}

function shape(r: Row, slugs: Map<string, string>): KnownClub {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    city: r.city,
    region: r.region ?? "",
    focus: r.focus,
    listed: r.listed,
    claimedSlug: r.claimed_club_id ? slugs.get(r.claimed_club_id) ?? null : null,
  };
}

const COLS = "id, slug, name, city, region, focus, listed, claimed_club_id";

/** Public clubs in each state, for the directory home. */
export async function stateCounts(): Promise<{ code: string; name: string; count: number }[]> {
  const counts = new Map<string, number>();
  for (const c of await finderClubs()) {
    if (STATE_NAMES[c.region]) counts.set(c.region, (counts.get(c.region) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([code, count]) => ({ code, name: stateName(code), count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function clubsInState(code: string): Promise<KnownClub[]> {
  return (await finderClubs()).filter((c) => c.region === code);
}

export async function knownClub(code: string, slug: string): Promise<KnownClub | null> {
  const { data } = await supabaseAdmin
    .from("known_clubs")
    .select(COLS)
    .eq("country", "US")
    .eq("region", code)
    .eq("slug", slug)
    .eq("hidden", false)
    .maybeSingle();
  if (!data) return null;
  const slugs = await claimedSlugs([data as Row]);
  return shape(data as Row, slugs);
}

export type FinderClub = KnownClub & { lat: number | null; lng: number | null; href: string };

/** Cleared when a club is claimed, so its badge and link change right away. */
export const CLUB_DIRECTORY_TAG = "club-directory";

// One saved copy of the list for every directory page, instead of reading the database on each
// visit. Public club info only: nothing about the visitor goes in here.
const loadFinderClubs = unstable_cache(
  async (): Promise<FinderClub[]> => {
    const { data, error } = await supabaseAdmin
      .from("known_clubs")
      .select(COLS)
      .eq("country", "US")
      .eq("listed", true)
      .eq("hidden", false)
      .order("name");
    // Throwing keeps a failed read from being saved as an empty directory.
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Row[];
    const slugs = await claimedSlugs(rows);
    return rows.map((r) => {
      const p = clubPoint(r.city, r.region);
      const k = shape(r, slugs);
      const href = k.claimedSlug ? `/c/${k.claimedSlug}` : knownClubPath(k.region, k.slug);
      return { ...k, lat: p?.lat ?? null, lng: p?.lng ?? null, href };
    });
  },
  ["club-directory"],
  { revalidate: 600, tags: [CLUB_DIRECTORY_TAG] }
);

/** Every public club with a rough map point, for the finder on the directory home. */
export async function finderClubs(): Promise<FinderClub[]> {
  try {
    return await loadFinderClubs();
  } catch (e) {
    console.error("[club directory]", e);
    return [];
  }
}

export type MyClub = { slug: string; name: string; city: string | null; state: string | null; role: string | null; status: string | null; href: string };

/** The clubs this person belongs to (or asked to join), the Society included. */
export async function myClubs(userId: string): Promise<MyClub[]> {
  const { data } = await supabaseAdmin
    .from("club_members")
    .select("role, status, clubs!inner(slug, name, city, state, features)")
    .eq("user_id", userId);
  const out: MyClub[] = [];
  for (const r of (data ?? []) as unknown as {
    role: string | null;
    status: string | null;
    clubs: { slug: string; name: string; city: string | null; state: string | null; features: unknown };
  }[]) {
    if (!["active", "lapsed", "pending", "prospect"].includes(r.status ?? "")) continue;
    const c = r.clubs;
    // Old clubs from before the new club pages have nowhere to send anyone.
    const beta = Boolean((c.features as { beta?: boolean } | null)?.beta);
    if (c.slug !== SOCIETY_SLUG && !beta) continue;
    out.push({
      slug: c.slug,
      name: c.name,
      city: c.city,
      state: c.state,
      role: r.role,
      status: r.status,
      href: c.slug === SOCIETY_SLUG ? "/society/home" : `/c/${c.slug}`,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
