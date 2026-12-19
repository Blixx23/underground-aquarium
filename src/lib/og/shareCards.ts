import { supabasePublic } from "@/lib/supabase/public";
import { categoryLabel } from "@/lib/marketplace/categories";
import { formatPrice } from "@/lib/marketplace/listings";
import { getRegion, getRegionCounts, countFor, getStateGroup } from "@/lib/marketplace/regions";
import { getPlaceStores, groupCities, stateName, STATE_NAMES } from "@/lib/stores/places";
import { parseCode } from "@/lib/certificates/code";
import { LEVEL_LABEL, normaliseLevel } from "@/lib/courses/levels";
import { sizeBySlug } from "@/lib/tankBuilder/sizes";
import { computeEquipment } from "@/lib/tankBuilder/engine";
import { getHelpArticle } from "@/lib/help/content";
import { loadGuide } from "@/lib/breeding/guides";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CLUB_DIRECTORY_PUBLIC, clubsInState, finderClubs, knownClub } from "@/lib/clubs/directory";
import { clubFacts } from "@/lib/clubs/facts";
import { CLUB_PAGES_PUBLIC, readFeatures } from "@/lib/clubs/site";
import { loadAuction, loadLots } from "@/lib/auctions/core";

/**
 * What goes on the share card for a page. Every card is built from our own
 * data, looked up from the page's path, so nobody can make a card that says
 * something the page doesn't.
 */
export type ShareCard = {
  /** Small teal (or gold) line above the title. */
  kicker: string;
  title: string;
  /** One line under the title. */
  sub?: string | null;
  /** Up to four short facts shown as pills. */
  chips?: string[];
  /** A photo for the round frame. Our fish when there isn't one. */
  photo?: string | null;
  /** Gold for the Society and certificates, teal for everything else. */
  tone?: "teal" | "gold";
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Section pages. Short and specific, so a shared link says what it is. */
const STATIC: Record<string, ShareCard> = {
  "/courses": {
    kicker: "FREE COURSES",
    title: "Learn Fishkeeping the Right Way",
    sub: "Guided lessons, quizzes, a certificate and a profile badge.",
    chips: ["Free", "Certificate", "Beginner to expert"],
  },
  "/marketplace": {
    kicker: "FREE CLASSIFIEDS",
    title: "Buy, Sell & Trade Aquarium Fish Near You",
    sub: "Fish, shrimp, coral, plants, tanks and gear from local hobbyists.",
    chips: ["Free to post", "No fees", "Live fish welcome"],
  },
  "/aquarium-stores": {
    kicker: "FISH STORE FINDER",
    title: "Find an Aquarium Store Near You",
    sub: "Independent fish stores across the US, with hours and reviews.",
    chips: ["All 50 states", "Reviews", "Directions"],
  },
  "/stores": {
    kicker: "LOCAL FISH STORES",
    title: "Local Fish Stores Near You",
    sub: "See what each shop carries, read reviews, get directions.",
    chips: ["Reviews", "Hours", "Directions"],
  },
  "/events": {
    kicker: "EVENTS",
    title: "Fish Swaps, Auctions & Club Meetings",
    sub: "Aquarium events across the US. Find one near you or post your own.",
    chips: ["Swaps", "Auctions", "Expos", "Free to post"],
  },
  "/forums": {
    kicker: "FORUMS",
    title: "Ask Real Fish Keepers",
    sub: "Beginner help, fish health, planted tanks, saltwater and breeding.",
  },
  "/feed": {
    kicker: "COMMUNITY",
    title: "Tanks, Spawns & Fish Room Updates",
    sub: "What the community is breeding, building and selling right now.",
  },
  "/society": {
    kicker: "THE SOCIETY",
    title: "Underground Aquarium Society",
    sub: "Judged breeder awards, a species registry and signed certificates.",
    chips: ["Breeder awards", "Certificates", "Nationwide"],
    tone: "gold",
  },
  "/verify": {
    kicker: "CERTIFICATE REGISTRY",
    title: "Verify a Certificate",
    sub: "Check any certificate issued by Underground Aquarium.",
    tone: "gold",
  },
  "/help": {
    kicker: "HELP CENTER",
    title: "How Can We Help?",
    sub: "Posting, messaging, forums, the Society, tools and your account.",
  },
  "/glossary": {
    kicker: "AQUARIUM GLOSSARY",
    title: "200+ Fishkeeping Terms, Explained",
    sub: "From ammonia and cycling to ich and KH, in plain English.",
    chips: ["Searchable", "Plain English", "Free"],
  },
  // The homepage, and the fallback picture for any page without its own card.
  "/": {
    kicker: "FREE FOR FISHKEEPERS",
    title: "Underground Aquarium",
    sub: "Local fish stores, free classifieds, care guides and tools for the aquarium hobby.",
    chips: ["Fish stores", "Classifieds", "Tank Builder", "Water Check"],
  },
  // The app announcement: feed posts about the app use this as their picture.
  "/get": {
    kicker: "NOW ON THE APP STORE",
    title: "Underground Aquarium in Your Pocket",
    sub: "Alerts when the fish you want is listed near you, Water Check at the tank, messages on the go.",
    chips: ["Free", "iPhone", "Android soon"],
  },
  "/water-check": {
    kicker: "FREE TOOL",
    title: "Water Check",
    sub: "Enter your test results and see what they mean for your fish.",
    chips: ["Ammonia", "Nitrite", "Nitrate", "pH"],
  },
  "/tank-builder": {
    kicker: "FREE TOOL",
    title: "Tank Builder",
    sub: "Pick your tank and fish. See what gets along and what fits.",
    chips: ["Compatibility", "Stocking", "Heater & filter"],
  },
  "/where-to-sell-aquarium-fish": {
    kicker: "GUIDE",
    title: "Where to Sell Aquarium Fish",
    sub: "Every real option for selling fish, shrimp and plants locally.",
    chips: ["Free", "Local", "Live fish welcome"],
  },
  "/breeding": {
    kicker: "BREEDING GUIDES",
    title: "How to Breed Aquarium Fish",
    sub: "Step-by-step guides for fish, shrimp, snails and plants, beginner to expert.",
    chips: ["200+ species", "Spawning", "Raising fry"],
  },
  "/breeding/crossbreeding": {
    kicker: "BREEDING GUIDE",
    title: "Which Aquarium Fish Can Crossbreed?",
    sub: "Fish and shrimp that hybridize, and whether the young are fertile.",
    chips: ["Livebearers", "Cichlids", "Shrimp"],
  },
  "/fish-swaps": {
    kicker: "SWAPS & AUCTIONS",
    title: "Fish Swaps Near You",
    sub: "Aquarium swap meets, frag swaps, club auctions and shows.",
    chips: ["Swap meets", "Frag swaps", "Auctions"],
  },
  "/guides": {
    kicker: "FREE GUIDES",
    title: "Fishkeeping Guides in Plain English",
    sub: "Fish health, freshwater, plants, saltwater, equipment and breeding.",
    chips: ["Free", "Plain English"],
  },
  "/ich-in-fish": {
    kicker: "FISH HEALTH GUIDE",
    title: "Ich in Fish: White Spot Disease",
    sub: "How to spot it, why the spots come back, and how to treat it safely.",
    chips: ["Signs", "Treatment", "Prevention"],
  },
  "/about": {
    kicker: "ABOUT US",
    title: "By Hobbyists, for Hobbyists",
    sub: "Free classifieds, care guides, forums, fish stores and the Society.",
  },
};

async function courseCard(slug: string): Promise<ShareCard | null> {
  const full = await supabasePublic
    .from("courses")
    .select("id, title, subtitle, est_minutes, badge_title, level, members_only")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  let c = full.data as {
    id: string;
    title: string;
    subtitle: string | null;
    est_minutes: number | null;
    badge_title: string | null;
    level?: string | null;
    members_only?: boolean | null;
  } | null;
  // level and members_only arrive with course_levels.sql.
  if (full.error) {
    const { data } = await supabasePublic
      .from("courses")
      .select("id, title, subtitle, est_minutes, badge_title")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
    c = data;
  }
  if (!c) return null;

  const { count } = await supabasePublic
    .from("course_sections")
    .select("id", { count: "exact", head: true })
    .eq("course_id", c.id);

  const chips = [
    count ? plural(count, "lesson") : null,
    c.est_minutes ? `About ${c.est_minutes} min` : null,
    c.members_only ? "Society members" : LEVEL_LABEL[normaliseLevel(c.level)],
    "Certificate + badge",
  ].filter((x): x is string => !!x);

  return {
    kicker: c.members_only ? "SOCIETY CLASS" : "FREE COURSE",
    title: c.title,
    sub: c.subtitle,
    chips,
    tone: c.members_only ? "gold" : "teal",
  };
}

async function certificateCard(raw: string): Promise<ShareCard | null> {
  const parsed = parseCode(decodeURIComponent(raw));
  if (parsed.state !== "valid" && parsed.state !== "legacy") return null;
  const { data } = await supabasePublic.rpc("verify_certificate", { p_code: parsed.code });
  const r = ((data as
    | { kind: string; title: string | null; program_name: string; recipient_name: string; status: string; issued_at: string }[]
    | null) ?? [])[0];
  // Only a certificate that stands gets a card. Anything else gets the plain one.
  if (!r || r.status !== "valid") return null;
  const awarded =
    r.kind === "membership"
      ? "Society Member"
      : r.kind === "species"
        ? `Certified ${r.title ?? ""} Breeder`
        : r.kind === "course"
          ? r.title ?? "Course Completed"
          : r.title ?? r.program_name;
  const year = new Date(r.issued_at).getFullYear();
  return {
    kicker: r.kind === "course" ? "COURSE COMPLETED" : "VERIFIED CERTIFICATE",
    title: awarded,
    sub: `Awarded to ${r.recipient_name}`,
    chips: ["Verified", r.program_name, String(year)],
    tone: "gold",
  };
}

/**
 * A classified ad, for sellers sharing it in Facebook groups, Reddit and
 * texts: the photo, the price and where, branded, so every share points
 * buyers back here. Only live ads get a card.
 */
async function listingCard(slug: string): Promise<ShareCard | null> {
  const { data } = await supabasePublic
    .from("listings")
    .select("title, price_cents, is_free, is_wanted, category, city, images, state_code, region_slug, status, expires_at")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();
  const l = data as {
    title: string;
    price_cents: number | null;
    is_free: boolean;
    is_wanted: boolean;
    category: string;
    city: string | null;
    images: string[] | null;
    state_code: string;
    region_slug: string;
    expires_at: string | null;
  } | null;
  if (!l || (l.expires_at && new Date(l.expires_at).getTime() < Date.now())) return null;
  const r = await getRegion(l.state_code, l.region_slug);
  const where = `${r?.name ?? l.city ?? l.state_code}, ${l.state_code}`.toUpperCase();
  const price = l.is_wanted ? "Wanted" : l.is_free || l.price_cents === 0 ? "Free" : formatPrice(l.price_cents);
  return {
    kicker: l.is_wanted ? `WANTED IN ${where}` : l.is_free ? `FREE IN ${where}` : `FOR SALE IN ${where}`,
    title: l.title,
    sub: l.is_wanted ? "Got one? Message them free on Underground Aquarium." : "Message the seller free on Underground Aquarium.",
    chips: [price, categoryLabel(l.category), "Local pickup", "No fees"],
    photo: l.images?.[0] ?? null,
  };
}

async function regionCard(state: string, slug: string): Promise<ShareCard | null> {
  const r = await getRegion(state, slug);
  if (!r) return null;
  const n = countFor(await getRegionCounts(), r);
  return {
    kicker: "LOCAL CLASSIFIEDS",
    title: `Aquarium Fish for Sale in ${r.name}`,
    sub: `Buy, sell and trade with hobbyists in ${r.name}, ${r.state_code}.`,
    chips: [n > 0 ? plural(n, "listing") : "Be the first to post", "Free to post", "No fees"],
  };
}

async function stateMarketCard(state: string): Promise<ShareCard | null> {
  const g = await getStateGroup(state);
  if (!g) return null;
  return {
    kicker: "LOCAL CLASSIFIEDS",
    title: `Aquarium Fish for Sale in ${g.name}`,
    sub: `Fish, shrimp, coral, plants and gear across ${g.name}.`,
    chips: [
      g.listingCount > 0 ? plural(g.listingCount, "listing") : "Free to post",
      plural(g.regions.length, "area"),
      "No fees",
    ],
  };
}

async function storesStateCard(state: string): Promise<ShareCard | null> {
  const code = state.toUpperCase();
  if (!STATE_NAMES[code]) return null;
  const stores = (await getPlaceStores()).filter((s) => s.state === code);
  if (!stores.length) return null;
  const cities = groupCities(stores).size;
  return {
    kicker: "FISH STORE FINDER",
    title: `Aquarium Stores in ${stateName(code)}`,
    sub: "Independent fish stores with addresses, hours and reviews.",
    chips: [plural(stores.length, "shop"), plural(cities, "city", "cities")],
  };
}

async function storesCityCard(state: string, city: string): Promise<ShareCard | null> {
  const all = await getPlaceStores();
  const c = groupCities(all).get(`${state.toUpperCase()}/${city.toLowerCase()}`);
  if (!c) return null;
  const rated = c.stores.filter((s) => s.rating_count > 0).length;
  return {
    kicker: "FISH STORE FINDER",
    title: `Aquarium Stores in ${c.name}, ${c.state}`,
    sub: c.stores
      .slice(0, 3)
      .map((s) => s.name)
      .join(", "),
    chips: [plural(c.stores.length, "fish shop"), rated ? `${rated} with reviews` : "Hours", "Directions"],
  };
}

async function forumCard(slug: string): Promise<ShareCard | null> {
  const { data: cat } = await supabasePublic
    .from("forum_categories")
    .select("id, name, description, is_public")
    .eq("slug", slug)
    .maybeSingle();
  if (!cat || !cat.is_public) return null;
  const { count } = await supabasePublic
    .from("forum_threads")
    .select("id", { count: "exact", head: true })
    .eq("category_id", cat.id)
    .is("hidden_at", null);
  return {
    kicker: "FORUM",
    title: cat.name,
    sub: cat.description ?? "Questions and answers from fellow fish keepers.",
    chips: count ? [plural(count, "topic"), "Ask a question"] : ["Ask a question"],
  };
}

async function glossaryCard(slug: string): Promise<ShareCard | null> {
  const { data } = await supabasePublic
    .from("glossary_terms")
    .select("term, category, definition")
    .eq("slug", slug)
    .maybeSingle();
  if (!data) return null;
  return {
    kicker: "AQUARIUM GLOSSARY",
    title: data.term,
    sub: data.definition,
    chips: data.category ? [data.category] : [],
  };
}

function tankSizeCard(slug: string): ShareCard | null {
  const t = sizeBySlug(slug);
  if (!t) return null;
  const e = computeEquipment(t.gallons, 50, false);
  return {
    kicker: "TANK BUILDER",
    title: `${t.gallons} Gallon Tank Stocking Ideas`,
    sub: "Stocking plans checked for compatibility, plus the gear it needs.",
    chips: [`${e.heaterWattsLow}-${e.heaterWattsHigh} W heater`, `${e.filterGphLow}-${e.filterGphHigh} GPH filter`],
  };
}

function helpCard(slug: string): ShareCard | null {
  const a = getHelpArticle(slug, "member");
  if (!a) return null;
  return { kicker: "HELP CENTER", title: a.title, sub: a.summary };
}

async function breedingCard(slug: string): Promise<ShareCard | null> {
  const g = await loadGuide(slug);
  if (!g) return null;
  return {
    kicker: /propagat/i.test(g.seoTitle) ? "PROPAGATION GUIDE" : "BREEDING GUIDE",
    // The guide's own title, without the part after the colon.
    title: g.seoTitle.split(":")[0].trim(),
    sub: g.scientific,
    chips: [g.classLetter ? `Class ${g.classLetter}` : null, g.category, "Step by step"].filter((x): x is string => !!x),
  };
}

// Club cards follow the same switches as the pages: nothing while a section is hidden, and
// never for a test club, so a card can't give away a page people can't open yet.

async function clubsHomeCard(): Promise<ShareCard | null> {
  if (!CLUB_DIRECTORY_PUBLIC) return null;
  const clubs = await finderClubs();
  if (!clubs.length) return null;
  return {
    kicker: "CLUB FINDER",
    title: "Find an Aquarium Club Near You",
    sub: "Meetings, auctions and fishkeepers in your area.",
    chips: [plural(clubs.length, "club"), plural(new Set(clubs.map((c) => c.region)).size, "state"), "Free"],
  };
}

async function clubsStateCard(state: string): Promise<ShareCard | null> {
  const code = state.toUpperCase();
  if (!CLUB_DIRECTORY_PUBLIC || !STATE_NAMES[code]) return null;
  const clubs = await clubsInState(code);
  if (!clubs.length) return null;
  return {
    kicker: "CLUB FINDER",
    title: `Aquarium Clubs in ${stateName(code)}`,
    sub: "Local clubs, where they are and when they meet.",
    chips: [plural(clubs.length, "club"), "Freshwater", "Saltwater", "Ponds"],
  };
}

async function knownClubCard(state: string, slug: string): Promise<ShareCard | null> {
  const code = state.toUpperCase();
  if (!CLUB_DIRECTORY_PUBLIC || !STATE_NAMES[code]) return null;
  const c = await knownClub(code, slug);
  if (!c) return null;
  // First sentence only: "Usually the first Saturday of the month, from 3 pm."
  const meets = clubFacts(c.slug)?.meets?.split(/(?<=\.)\s/)[0];
  const town = c.city?.replace(/\s*\(.*\)$/, "");
  return {
    kicker: "AQUARIUM CLUB",
    title: c.name,
    sub: meets ?? "See where they are and get told when they join.",
    chips: [town ? `${town}, ${code}` : stateName(code), c.focus].filter((x): x is string => !!x),
  };
}

type ClubCardRow = { id: string; name: string; city: string | null; state: string | null; logo_url: string | null; features: unknown };

async function publicClub(slug: string): Promise<ClubCardRow | null> {
  if (!CLUB_PAGES_PUBLIC) return null;
  const { data } = await supabaseAdmin.from("clubs").select("id, name, city, state, logo_url, features").eq("slug", slug).maybeSingle();
  const c = data as ClubCardRow | null;
  const f = readFeatures(c?.features);
  return c && f.beta && !f.test ? c : null;
}

async function clubCard(slug: string): Promise<ShareCard | null> {
  const c = await publicClub(slug);
  if (!c) return null;
  const place = [c.city, c.state].filter(Boolean).join(", ");
  return {
    kicker: "AQUARIUM CLUB",
    title: c.name,
    sub: "News, meetings and auctions, all in one place.",
    chips: place ? [place] : [],
    photo: c.logo_url,
  };
}

async function auctionCard(clubSlug: string, slug: string): Promise<ShareCard | null> {
  const c = await publicClub(clubSlug);
  if (!c) return null;
  const a = await loadAuction(c.id, slug);
  if (!a || a.status === "draft" || a.status === "cancelled") return null;
  const lots = await loadLots(a.id);
  // No dates or "live now": shared pictures get saved for days and would go stale.
  return {
    kicker: "CLUB AUCTION",
    title: a.title,
    sub: `Hosted by ${c.name}`,
    chips: [lots.length ? plural(lots.length, "lot") : null, "Bid online", a.pickup_area ? `Pickup: ${a.pickup_area}` : null].filter(
      (x): x is string => !!x && x.length <= 40
    ),
    photo: lots.find((l) => l.photos.length)?.photos[0] ?? c.logo_url,
  };
}

/** The card for a page path, or null when there isn't one (the route then 404s). */
export async function shareCardFor(path: string): Promise<ShareCard | null> {
  const clean = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (STATIC[clean]) return STATIC[clean];

  const p = clean.split("/").filter(Boolean);
  try {
    if (p[0] === "courses" && p.length === 2) return await courseCard(p[1]);
    if (p[0] === "verify" && p.length === 2) return await certificateCard(p[1]);
    if (p[0] === "listing" && p.length === 2) return await listingCard(p[1]);
    if (p[0] === "marketplace" && p.length === 3) return await regionCard(p[1], p[2]);
    if (p[0] === "marketplace" && p.length === 2) return await stateMarketCard(p[1]);
    if (p[0] === "aquarium-stores" && p.length === 3) return await storesCityCard(p[1], p[2]);
    if (p[0] === "aquarium-stores" && p.length === 2) return await storesStateCard(p[1]);
    if (p[0] === "forums" && p.length === 2) return await forumCard(p[1]);
    if (p[0] === "glossary" && p.length === 2) return await glossaryCard(p[1]);
    if (p[0] === "tank-builder" && p.length === 2) return tankSizeCard(p[1]);
    if (p[0] === "help" && p.length === 2) return helpCard(p[1]);
    if (p[0] === "breeding" && p.length === 2) return await breedingCard(p[1]);
    if (p[0] === "clubs" && p.length === 1) return await clubsHomeCard();
    if (p[0] === "clubs" && p.length === 2) return await clubsStateCard(p[1]);
    if (p[0] === "clubs" && p.length === 3) return await knownClubCard(p[1], p[2]);
    if (p[0] === "c" && p.length === 2) return await clubCard(p[1]);
    if (p[0] === "c" && p.length === 4 && p[2] === "auctions") return await auctionCard(p[1], p[3]);
  } catch {
    return null;
  }
  return null;
}
