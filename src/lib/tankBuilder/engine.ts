import { popularityRank } from "@/lib/tankBuilder/popular";
import { CARE } from "@/lib/data/facts";

import { celsiusDeep } from "@/lib/units";
export type Species = {
  slug: string;
  common_name: string;
  /** Other names people search by ("Weather Loach", "Golden Leopard Dojo"). */
  also_known_as?: string[] | null;
  scientific_name: string | null;
  group_name: string | null;
  water_type: string | null;
  temp_min_f: number | null;
  temp_max_f: number | null;
  ph_min: number | null;
  ph_max: number | null;
  gh_min: number | null;
  gh_max: number | null;
  max_size_in: number | null;
  min_tank_gal: number | null;
  temperament: string | null;
  social: string | null;
  min_group_size: number | null;
  swim_level: string | null;
  diet: string | null;
  fin_nipper: boolean | null;
  /** False for fish that eat or uproot live plants. Optional so older selects still fit. */
  plant_safe?: boolean | null;
  suitability: string | null;
  /** The parent species for varieties and color forms. */
  parent_slug?: string | null;
  /** Species this one can crossbreed with (filled by the loader from species_crosses). */
  crosses?: { slug: string; outcome: string; note: string }[];
  /** A member photo of the fish, when one is approved (the builder's library only). */
  photo?: string | null;
};

export type StockItem = { species: Species; qty: number };

/** The species columns the builder and Water Check read. */
export const BUILDER_SPECIES_COLUMNS =
  "slug, common_name, also_known_as, scientific_name, group_name, water_type, temp_min_f, temp_max_f, ph_min, ph_max, gh_min, gh_max, max_size_in, min_tank_gal, temperament, social, min_group_size, swim_level, diet, fin_nipper, plant_safe, suitability, parent_slug";

/** A one-tap change the builder can make to clear an issue. */
export type IssueFix =
  | { label: string; type: "remove"; slug: string }
  | { label: string; type: "qty"; slug: string; qty: number }
  | { label: string; type: "gallons"; gallons: number };

export type Issue = {
  level: "conflict" | "caution" | "note";
  title: string;
  detail: string;
  /** Species the issue is about, so the list can mark them. */
  slugs?: string[];
  fixes?: IssueFix[];
};

export type Equipment = {
  heaterWattsLow: number;
  heaterWattsHigh: number;
  filterGphLow: number;
  filterGphHigh: number;
  heaterNote: string | null;
  /** False when every fish is happy at room temperature (goldfish, WCMM...). */
  heaterNeeded: boolean;
  /** Where to set the heater: the middle of the range everyone shares. */
  setPointF: number | null;
};

export type Stocking = {
  pct: number;
  level: "ok" | "near" | "over";
  label: string;
  reasoning: string;
};

export type Range = { lo: number; hi: number } | null;

export type SharedWater = {
  temp: Range;
  ph: Range;
  gh: Range;
};

export type BuildResult = {
  equipment: Equipment;
  stocking: Stocking;
  issues: Issue[];
  water: SharedWater;
  /** 0-100, a quick read of how well the whole build fits together. */
  score: number;
};

const MESSY_GROUPS = new Set([
  "Goldfish & Coldwater",
  "Cichlids - New World",
  "Cichlids - African Rift Lake",
  "Plecos (L-number Catfish)",
  "Other Catfish",
  "Oddballs & Specialty",
]);
const LIGHT_GROUPS = new Set(["Shrimp", "Snails"]);
const INVERT_GROUPS = new Set(["Shrimp", "Snails", "Crabs", "Crayfish", "Invertebrates", "Other Invertebrates"]);

// ---------------------------------------------------------------------------
// TUNING KNOBS: turn these to make the whole tool warmer or stricter.
//
// Tank size vs. a species' recommended minimum (gallons / min_tank_gal):
//   ratio >= 1.0                     -> no flag at all
//   TANK_TIP_RATIO .. 1.0            -> gentle "note" (NOT counted as a problem)
//   TANK_TIGHT_RATIO .. TANK_TIP     -> "caution" (amber, workable but tight)
//   below TANK_TIGHT_RATIO           -> "conflict" (red, genuinely too small)
const TANK_TIP_RATIO = 0.8;
const TANK_TIGHT_RATIO = 0.6;

// Stocking: % of a deliberately conservative ceiling before we flag it.
const STOCK_OVER_PCT = 130;
const STOCK_NEAR_PCT = 90;
// ---------------------------------------------------------------------------

/** 231 cubic inches in a US gallon. */
export const CUBIC_IN_PER_GAL = 231;
export const LITERS_PER_GAL = 3.78541;

/** Gallons from inside dimensions in inches. */
export function gallonsFromInches(length: number, width: number, height: number): number {
  if (!(length > 0 && width > 0 && height > 0)) return 0;
  return (length * width * height) / CUBIC_IN_PER_GAL;
}

export function galToL(g: number): number {
  return g * LITERS_PER_GAL;
}
export function lToGal(l: number): number {
  return l / LITERS_PER_GAL;
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export function isInvert(s: Species): boolean {
  return INVERT_GROUPS.has(s.group_name ?? "") || /shrimp|snail|crab|crayfish|invert/i.test(s.group_name ?? "");
}

export function isAggressive(s: Species): boolean {
  const t = norm(s.temperament);
  return /aggress|territor|predat/.test(t) && !/semi/.test(t);
}
export function isSemiAggressive(s: Species): boolean {
  return /semi/.test(norm(s.temperament));
}
export function isPeaceful(s: Species): boolean {
  const t = norm(s.temperament);
  return /peace|docile|calm|community/.test(t) && !/aggress/.test(t);
}
function isPredator(s: Species): boolean {
  return /carniv|pisciv|predat/.test(norm(s.diet)) || /predat/.test(norm(s.temperament));
}

/** Slow, long-finned fish that nippers go for. */
const LONG_FIN =
  /betta|angelfish|\bangel\b|guppy|gourami|fancy goldfish|oranda|ryukin|veil|long ?fin|lionhead|telescope|fantail|siamese fighting/i;

/** Which layer of the tank a fish lives in. */
export function swimZone(s: Species): "top" | "mid" | "bottom" | "all" {
  const z = norm(s.swim_level);
  if (/all|any|every/.test(z)) return "all";
  if (/bottom|substrate|floor/.test(z)) return "bottom";
  if (/top|surface/.test(z)) return "top";
  if (/mid|middle/.test(z)) return "mid";
  if (isInvert(s)) return "bottom";
  return "mid";
}

function wasteFactor(s: Species): number {
  const g = s.group_name ?? "";
  if (LIGHT_GROUPS.has(g) || isInvert(s)) return 0.3;
  if (MESSY_GROUPS.has(g)) return 1.6;
  return 1.0;
}

export function computeStocking(gallons: number, stock: StockItem[]): Stocking {
  let load = 0;
  for (const { species, qty } of stock) {
    const size = species.max_size_in && species.max_size_in > 0 ? species.max_size_in : 1;
    load += size * wasteFactor(species) * Math.max(0, qty);
  }
  // Conservative ceiling: ~1.5 waste-adjusted adult-inches of fish per gallon.
  const capacity = gallons * 1.5;
  const pct = capacity > 0 ? Math.round((load / capacity) * 100) : 0;

  let level: Stocking["level"] = "ok";
  let label = "Comfortably stocked";
  if (pct > STOCK_OVER_PCT) {
    level = "over";
    label = "Overstocked";
  } else if (pct >= STOCK_NEAR_PCT) {
    level = "near";
    label = "Near capacity";
  } else if (pct < 35) {
    label = "Lightly stocked";
  }

  const reasoning =
    "Worked out from the adult size and waste output of your fish against a deliberately cautious limit. Treat it as a guide: strong filtration and regular water changes give you more headroom.";

  return { pct, level, label, reasoning };
}

/** The part of every species' range they all share, or null if they don't. */
function overlap(list: Species[], lo: (s: Species) => number | null, hi: (s: Species) => number | null): {
  range: Range;
  known: Species[];
} {
  const known = list.filter((s) => lo(s) != null && hi(s) != null);
  if (known.length === 0) return { range: null, known };
  const l = Math.max(...known.map((s) => lo(s) as number));
  const h = Math.min(...known.map((s) => hi(s) as number));
  return { range: l <= h ? { lo: l, hi: h } : null, known };
}

/**
 * When ranges don't overlap, find the fish whose removal would fix it, so the
 * message can name the odd one out instead of just saying "they differ".
 */
function oddOneOut(
  known: Species[],
  lo: (s: Species) => number | null,
  hi: (s: Species) => number | null
): Species | null {
  if (known.length < 3) return null;
  for (const s of known) {
    const rest = known.filter((x) => x !== s);
    if (overlap(rest, lo, hi).range) return s;
  }
  return null;
}

export function computeEquipment(
  gallons: number,
  stockingPct: number,
  messy: boolean,
  temp: Range = null,
  coldwater = false
): Equipment {
  const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);
  const heaterWattsLow = gallons > 0 ? round5(gallons * 3) : 0;
  const heaterWattsHigh = gallons > 0 ? round5(gallons * 5) : 0;

  const filterHighX = stockingPct >= STOCK_NEAR_PCT || messy ? 8 : 6;
  const filterGphLow = Math.round(gallons * 4);
  const filterGphHigh = Math.round(gallons * filterHighX);

  const setPointF = temp ? Math.round((temp.lo + temp.hi) / 2) : null;
  const heaterNeeded = !coldwater;

  let heaterNote: string | null = null;
  if (coldwater) {
    heaterNote =
      "Everything here is happy at room temperature, so you likely don't need a heater. Keep the tank away from windows and heat vents to hold the temperature steady.";
  } else if (gallons >= CARE.twoHeatersFromGal) {
    heaterNote =
      "For a tank this size, two smaller heaters (one at each end) heat more evenly, and if one sticks on or dies the other covers for it.";
  }

  return { heaterWattsLow, heaterWattsHigh, filterGphLow, filterGphHigh, heaterNote, heaterNeeded, setPointF };
}

/** Standard US tank sizes, smallest first. */
export const COMMON_SIZES = [5, 10, 20, 29, 40, 55, 75, 90, 125, 150, 180, 220, 300];

/** The first common size where this stock sits comfortably below the "near capacity" line. */
function roomyTankSize(gallons: number, pct: number, atLeast = 0): number | null {
  const need = Math.max((gallons * pct) / (STOCK_NEAR_PCT - 5), atLeast);
  return COMMON_SIZES.find((s) => s > gallons && s >= need) ?? null;
}

/**
 * A species' recommended minimum, scaled for how many you keep. A schooling
 * fish's minimum already assumes a group; a big fish kept on its own doesn't,
 * so each extra one needs room too (two oscars need far more than one).
 */
function effectiveMinGal(s: Species, qty: number): number | null {
  if (s.min_tank_gal == null) return null;
  const solo = (s.min_group_size ?? 1) <= 1;
  if (qty > 1 && solo && (s.max_size_in ?? 0) >= 6 && s.min_tank_gal >= 40) {
    return Math.ceil((s.min_tank_gal * (1 + 0.5 * (qty - 1))) / 5) * 5;
  }
  return s.min_tank_gal;
}

const isBotiaLoach = (s: Species) =>
  /clown loach|yoyo loach|yo-yo loach|skunk loach|zebra loach|polka dot loach|dwarf chain loach|botia/i.test(s.common_name);
const isPuffer = (s: Species) => /puffer/i.test(`${s.group_name} ${s.common_name}`);
const isCrayOrCrab = (s: Species) => /cray|crab/i.test(`${s.group_name} ${s.common_name}`);
const isShrimp = (s: Species) => /shrimp/i.test(s.group_name ?? "") || /shrimp/i.test(s.common_name);
const isSnail = (s: Species) => /snail/i.test(`${s.group_name} ${s.common_name}`);
// Tiny crabs (Thai micro crabs) are kept with shrimp; only crabs and crayfish an inch or more hunt.
const catchesPrey = (s: Species) => isCrayOrCrab(s) && (s.max_size_in ?? 1) >= 1;
// Scuds (amphipods) and water lice (aquatic isopods): colony animals nearly every fish eats.
const isColonyInvert = (s: Species) =>
  /^(hyalella|gammarus|asellus|caecidotea|lirceus|crangonyx)\b/i.test(s.scientific_name ?? "") ||
  /\bscud|amphipod|isopod|water louse/i.test(s.common_name);
const isTriops = (s: Species) => /triops/i.test(`${s.common_name} ${s.scientific_name}`);
// Sesarmid crabs (vampire, red claw) live half out of the water and drown without land.
const needsLand = (s: Species) => /^(geosesarma|perisesarma|pseudosesarma|metasesarma|sesarma)\b/i.test(s.scientific_name ?? "");

function list(names: string[]): string {
  if (names.length <= 1) return names.join("");
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function buildTank(gallons: number, stock: StockItem[]): BuildResult {
  const issues: Issue[] = [];
  const g = Number.isFinite(gallons) && gallons > 0 ? gallons : 0;
  const species = stock.map((s) => s.species);
  const fish = species.filter((s) => !isInvert(s));

  // Crossbreeding: two species known to hybridize, or two color lines of one species.
  issues.push(...crossIssues(species));

  // Tank size vs. the species' recommended minimum: graduated, not all-or-nothing.
  for (const { species: s, qty } of stock) {
    const minGal = effectiveMinGal(s, qty);
    if (minGal == null || g <= 0) continue;
    if (g >= minGal) continue;
    const ratio = g / minGal;
    const gal = Math.round(g * 10) / 10;
    // More than one big fish: say why the number is higher than the usual minimum.
    if (minGal !== s.min_tank_gal) {
      issues.push({
        level: ratio >= TANK_TIGHT_RATIO ? "caution" : "conflict",
        title: `Not enough room for ${qty} ${s.common_name}${/s$/i.test(s.common_name) ? "" : "s"}`,
        detail: `One ${s.common_name} needs about ${s.min_tank_gal} gallons, and each extra one needs room of its own, so ${qty} need about ${minGal}. At ${gal} they'll be cramped and likely to fight.`,
        slugs: [s.slug],
        fixes: [
          { label: "Keep just one", type: "qty", slug: s.slug, qty: 1 },
          { label: `Try ${minGal} gallons`, type: "gallons", gallons: minGal },
        ],
      });
      continue;
    }
    if (ratio >= TANK_TIP_RATIO) {
      issues.push({
        level: "note",
        title: `${s.common_name} would like more room`,
        detail: `${s.min_tank_gal}+ gallons is the usual recommendation for ${s.common_name}. Your ${gal} can work, especially with strong filtration and regular maintenance, but plan to upgrade as they grow.`,
        slugs: [s.slug],
      });
    } else if (ratio >= TANK_TIGHT_RATIO) {
      issues.push({
        level: "caution",
        title: `${s.common_name} is tight in this tank`,
        detail: `${s.common_name} is usually kept in ${s.min_tank_gal}+ gallons, and ${gal} is on the small side. ${(s.min_group_size ?? 1) > 1 ? "Fine short term" : "Fine short term or for a single fish"}, but a bigger tank should be the plan.`,
        slugs: [s.slug],
        fixes: [
          { label: `Try ${s.min_tank_gal} gallons`, type: "gallons", gallons: s.min_tank_gal },
          { label: `Remove ${s.common_name}`, type: "remove", slug: s.slug },
        ],
      });
    } else {
      issues.push({
        level: "conflict",
        title: `${s.common_name} needs a much bigger tank`,
        detail: `${s.common_name} really needs around ${s.min_tank_gal} gallons. At ${gal} it would be stunted or constantly stressed. Hold off until you can size up.`,
        slugs: [s.slug],
        fixes: [
          { label: `Remove ${s.common_name}`, type: "remove", slug: s.slug },
          { label: `Try ${s.min_tank_gal} gallons`, type: "gallons", gallons: s.min_tank_gal },
        ],
      });
    }
  }

  // Mixed water types (freshwater vs brackish/marine): a real dealbreaker.
  // Compared case-insensitively so "Freshwater" and "freshwater" aren't a clash.
  const byType = new Map<string, Species[]>();
  for (const s of species) {
    const t = norm(s.water_type);
    if (!t) continue;
    byType.set(t, [...(byType.get(t) ?? []), s]);
  }
  if (byType.size > 1) {
    const parts = [...byType.values()].map(
      (arr) => `${arr[0].water_type}: ${list(arr.map((s) => s.common_name))}`
    );
    issues.push({
      level: "conflict",
      title: "Mixed water types",
      detail: `These fish need different kinds of water (${parts.join("; ")}). They can't share a tank.`,
      slugs: species.filter((s) => s.water_type).map((s) => s.slug),
    });
  }

  // Temperature: also a real dealbreaker. Name the fish that doesn't fit.
  const tLo = (s: Species) => s.temp_min_f;
  const tHi = (s: Species) => s.temp_max_f;
  const temp = overlap(species, tLo, tHi);
  if (temp.known.length > 1 && !temp.range) {
    const odd = oddOneOut(temp.known, tLo, tHi);
    issues.push({
      level: "conflict",
      title: "Temperature mismatch",
      detail: odd
        ? `${odd.common_name} (${odd.temp_min_f}-${odd.temp_max_f}°F) doesn't share a safe temperature with the rest. Everything else can live together.`
        : `There's no temperature that suits all of them: ${temp.known
            .map((s) => `${s.common_name} ${s.temp_min_f}-${s.temp_max_f}°F`)
            .join(", ")}.`,
      slugs: odd ? [odd.slug] : temp.known.map((s) => s.slug),
      fixes: odd ? [{ label: `Remove ${odd.common_name}`, type: "remove", slug: odd.slug }] : undefined,
    });
  }

  // pH: softer. Most captive-bred fish adapt to stable water.
  const pLo = (s: Species) => s.ph_min;
  const pHi = (s: Species) => s.ph_max;
  const ph = overlap(species, pLo, pHi);
  if (ph.known.length > 1 && !ph.range) {
    const odd = oddOneOut(ph.known, pLo, pHi);
    issues.push({
      level: "caution",
      title: "pH preferences differ",
      detail: odd
        ? `${odd.common_name} likes pH ${odd.ph_min}-${odd.ph_max}, which doesn't overlap with the others. Many fish settle into stable water fine, but it's worth knowing before you mix them.`
        : "Their ideal pH ranges don't overlap. Many fish settle into stable water fine, but it's worth knowing before you mix them.",
      slugs: odd ? [odd.slug] : ph.known.map((s) => s.slug),
      fixes: odd ? [{ label: `Remove ${odd.common_name}`, type: "remove", slug: odd.slug }] : undefined,
    });
  }

  // A sliver of overlap is technically compatible but hard to hold in practice.
  if (temp.range && temp.known.length > 1 && temp.range.hi - temp.range.lo < 3) {
    issues.push({
      level: "caution",
      title: "Very narrow temperature window",
      detail: `They only share ${temp.range.lo === temp.range.hi ? `${temp.range.lo}°F` : `${temp.range.lo}-${temp.range.hi}°F`}. That's hard to hold steady, and it keeps some of them at the edge of what they like.`,
      slugs: temp.known.map((s) => s.slug),
    });
  }

  // Hardness: soft-water and hard-water fish (tetras with African cichlids)
  // can pass the pH check yet still want very different water. A caution on
  // its own, only a note when the pH warning above already says the same thing.
  const gLo = (s: Species) => s.gh_min;
  const gHi = (s: Species) => s.gh_max;
  const hardness = overlap(species, gLo, gHi);
  if (hardness.known.length > 1 && !hardness.range) {
    const odd = oddOneOut(hardness.known, gLo, gHi);
    const phFlagged = ph.known.length > 1 && !ph.range;
    issues.push({
      level: phFlagged ? "note" : "caution",
      title: "Water hardness preferences differ",
      detail: odd
        ? `${odd.common_name} likes ${odd.gh_min}-${odd.gh_max} dGH, which doesn't overlap with the others. Soft-water and hard-water fish rarely do their best in the same tank.`
        : `Their ideal hardness ranges don't overlap (${hardness.known
            .map((s) => `${s.common_name} ${s.gh_min}-${s.gh_max} dGH`)
            .join(", ")}). Soft-water and hard-water fish rarely do their best in the same tank.`,
      slugs: odd ? [odd.slug] : hardness.known.map((s) => s.slug),
      fixes: odd ? [{ label: `Remove ${odd.common_name}`, type: "remove", slug: odd.slug }] : undefined,
    });
  }

  // Schooling minimums
  for (const { species: s, qty } of stock) {
    if (s.min_group_size != null && s.min_group_size > 1 && qty < s.min_group_size) {
      issues.push({
        level: "caution",
        title: `${s.common_name} needs a group`,
        detail: `Keep at least ${s.min_group_size} together. You have ${qty}. Too few leaves them stressed, hiding, and often nippier.`,
        slugs: [s.slug],
        fixes: [{ label: `Make it ${s.min_group_size}`, type: "qty", slug: s.slug, qty: s.min_group_size }],
      });
    }
  }

  // Fin nippers: a real problem with long-finned fish, a note otherwise.
  const nippers = species.filter((s) => s.fin_nipper);
  if (nippers.length > 0) {
    const targets = species.filter((s) => !s.fin_nipper && LONG_FIN.test(s.common_name));
    if (targets.length > 0) {
      // A betta with fin nippers is the classic mistake: call it a conflict.
      const betta = targets.some((t) => /betta/i.test(t.common_name));
      issues.push({
        level: betta ? "conflict" : "caution",
        title: "Fin nippers with long fins",
        detail: `${list(nippers.map((n) => n.common_name))} can nip fins, and ${list(
          targets.map((t) => t.common_name)
        )} ${targets.length === 1 ? "has" : "have"} the long, slow fins they go for. Swap one side, or keep the nippers in a bigger group to spread it out.`,
        slugs: [...nippers, ...targets].map((s) => s.slug),
        fixes: nippers.slice(0, 2).map((n) => ({ label: `Remove ${n.common_name}`, type: "remove" as const, slug: n.slug })),
      });
    } else if (species.length > 1) {
      issues.push({
        level: "note",
        title: "Fin nipper in the mix",
        detail: `${list(nippers.map((n) => n.common_name))} can nip fins. Nothing here has long fins, so it should be fine. Just avoid adding bettas, angelfish or fancy guppies later.`,
        slugs: nippers.map((s) => s.slug),
      });
    }
  }

  // Predation by size. Hunters and bullies go after anything half their size;
  // even peaceful fish swallow tankmates a quarter their size (goldfish and
  // angelfish eat neons). Snails are safe in their shells from smaller fish.
  const seen = new Set<string>();
  for (const a of species) {
    // Shrimp and snails don't eat fish; crayfish and crabs do.
    if (isInvert(a) && !/cray|crab/i.test(`${a.group_name} ${a.common_name}`)) continue;
    // Predators and bullies chase anything half their size. Semi-aggressive fish
    // only at a third (a swordtail doesn't eat platies), everyone else a quarter.
    const hunter = isPredator(a) || isAggressive(a);
    const semi = !hunter && isSemiAggressive(a);
    const aSize = a.max_size_in ?? 0;
    const prey: { s: Species; ratio: number }[] = [];
    for (const b of species) {
      // Small fish can't crack a snail shell; big cichlids, puffers and the like can.
      if (a.slug === b.slug || (/snail/i.test(`${b.group_name} ${b.common_name}`) && aSize < 8)) continue;
      const bSize = b.max_size_in ?? 0;
      const ratio = bSize > 0 ? aSize / bSize : 0;
      const risky = hunter
        ? ratio >= 2 && aSize >= 2.5
        : semi
        ? ratio >= 3 && aSize >= 3
        : ratio >= 4 && aSize >= 4;
      if (risky) {
        seen.add(`${a.slug}>${b.slug}`);
        prey.push({ s: b, ratio });
      }
    }
    if (prey.length === 0) continue;
    // One message per big fish, listing everything small enough to be food.
    prey.sort((x, y) => y.ratio - x.ratio);
    const serious = isPredator(a) || isAggressive(a) || prey.some((p) => p.ratio >= 4);
    // Being eaten is a dealbreaker, so a hunter, or any meat-eating fish five
    // times bigger, makes it a conflict. Shrimp and snails stay a caution:
    // plenty of people accept losing a few, and the invert rules below cover them.
    const eatsMeat = norm(a.diet) !== "herbivore";
    const fishPrey = prey.filter((p) => !isInvert(p.s));
    const dealbreaker =
      fishPrey.length > 0 && (isPredator(a) || isAggressive(a) || (eatsMeat && fishPrey.some((p) => p.ratio >= 5)));
    const names = prey.map((p) => p.s.common_name);
    const sizes = list(prey.map((p) => `${p.s.common_name} (${p.s.max_size_in}")`));
    // Sizes here are already full-grown, so "add them as adults" can't make the
    // risk go away. Borderline pairs get the honest, cautious version instead.
    const detail = serious
      ? `${a.common_name} grows to about ${aSize}", big enough to swallow ${sizes} even when they're full grown. Anything that fits in its mouth is at risk, often at night.`
      : `A full-grown ${a.common_name} (about ${aSize}") can catch fish half its size, and ${sizes} ${
          prey.length === 1 ? "sits" : "sit"
        } right at that edge even fully grown. Young ones are well within it, and the risk grows as the ${a.common_name} does. The safe choice is tankmates that stay more than half its size. If you keep them together, add them fully grown, keep the ${a.common_name} well fed, and count them often.`;
    issues.push({
      // On the safe side: a borderline pair is still worth a caution, not a quiet note.
      level: dealbreaker ? "conflict" : "caution",
      title:
        prey.length === 1 ? `${a.common_name} may eat ${names[0]}` : `${a.common_name} may eat smaller tankmates`,
      detail,
      slugs: [a.slug, ...prey.map((p) => p.s.slug)],
      fixes: serious ? [{ label: `Remove ${a.common_name}`, type: "remove", slug: a.slug }] : undefined,
    });
  }

  // Crayfish and crabs grab sleeping fish from the bottom whatever their size.
  const grabbers = species.filter(catchesPrey);
  const grabbable = fish.filter((s) => !grabbers.includes(s) && !seen.has(`${grabbers[0]?.slug}>${s.slug}`));
  if (grabbers.length > 0 && grabbable.length > 0) {
    issues.push({
      level: "caution",
      title: `${grabbers[0].common_name} can catch fish`,
      detail: `${grabbers[0].common_name} will grab slow or sleeping fish, especially bottom dwellers like ${list(
        grabbable.slice(0, 3).map((s) => s.common_name)
      )}. Fast, mid-water fish fare best, and lots of cover helps.`,
      slugs: [...grabbers, ...grabbable].map((s) => s.slug),
    });
  }

  // Shrimp and snail eaters. Size alone misses these: a pea puffer is smaller
  // than the shrimp it hunts, and assassin snails eat other snails.
  for (const a of species) {
    const prey: Species[] = [];
    let level: Issue["level"] = "caution";
    let why = "";
    if (isPuffer(a)) {
      prey.push(...species.filter((b) => b !== a && (isShrimp(b) || isSnail(b))));
      level = prey.some(isShrimp) ? "conflict" : "caution";
      why = `Puffers hunt shrimp and snails; it's what their beak-like teeth are for. ${
        prey.some(isShrimp) ? "Shrimp won't last." : "Snails here are food, which many puffer keepers use on purpose."
      }`;
    } else if (catchesPrey(a)) {
      prey.push(...species.filter((b) => b !== a && (isShrimp(b) || isSnail(b) || isColonyInvert(b)) && !isCrayOrCrab(b)));
      why = `${a.common_name} will catch shrimp, scuds and isopods and pick snails out of their shells, especially at night or when they're molting.`;
    } else if (/assassin snail/i.test(a.common_name)) {
      prey.push(...species.filter((b) => b !== a && isSnail(b) && !/assassin/i.test(b.common_name)));
      why = "Assassin snails hunt other snails. Small ones go first, and even bigger snails like nerites and mysteries get eaten over time.";
    } else if (isBotiaLoach(a)) {
      prey.push(...species.filter((b) => b !== a && isSnail(b)));
      level = "note";
      why = `${a.common_name} eats snails. Great for pest snails, bad news for snails you bought on purpose.`;
    }
    const fresh = prey.filter((b) => !seen.has(`${a.slug}>${b.slug}`));
    if (fresh.length === 0) continue;
    for (const b of fresh) seen.add(`${a.slug}>${b.slug}`);
    issues.push({
      level,
      title: fresh.length === 1 ? `${a.common_name} will eat ${fresh[0].common_name}` : `${a.common_name} will eat ${list(fresh.map((b) => b.common_name))}`,
      detail: why,
      slugs: [a.slug, ...fresh.map((b) => b.slug)],
      fixes:
        level === "note"
          ? undefined
          : [
              { label: `Remove ${a.common_name}`, type: "remove", slug: a.slug },
              ...fresh.slice(0, 1).map((b) => ({ label: `Remove ${b.common_name}`, type: "remove" as const, slug: b.slug })),
            ],
    });
  }

  // Shrimp with fish: adults often survive, babies rarely do.
  const shrimp = species.filter((s) => /shrimp/i.test(s.group_name ?? "") || /shrimp/i.test(s.common_name));
  const biggerFish = fish.filter((s) => (s.max_size_in ?? 0) >= 2);
  const shrimpAlreadyFlagged = shrimp.some((sh) => [...seen].some((k) => k.endsWith(`>${sh.slug}`)));
  if (shrimp.length > 0 && biggerFish.length > 0 && !shrimpAlreadyFlagged) {
    issues.push({
      level: "note",
      title: "Shrimp babies will get eaten",
      detail: `Adult ${shrimp[0].common_name} can live with ${list(
        biggerFish.slice(0, 3).map((s) => s.common_name)
      )}, but most baby shrimp will be eaten. Thick moss or plants give the colony a chance to grow.`,
      slugs: shrimp.map((s) => s.slug),
    });
  }

  // Scuds and water lice with fish: almost every fish eats them and their babies.
  const colony = species.filter((s) => isColonyInvert(s) && ![...seen].some((k) => k.endsWith(`>${s.slug}`)));
  const colonyEaters = fish.filter((s) => norm(s.diet) !== "herbivore");
  if (colony.length > 0 && colonyEaters.length > 0) {
    issues.push({
      level: colonyEaters.some((s) => (s.max_size_in ?? 0) >= 2) ? "caution" : "note",
      title: colony.length === 1 ? `Fish will eat the ${colony[0].common_name}` : "Fish will eat the scuds and isopods",
      detail: `${list(colonyEaters.slice(0, 3).map((s) => s.common_name))} will hunt ${list(
        colony.map((s) => s.common_name)
      )} and their babies. For a colony that grows, give them a tank of their own; with fish, thick moss, plants and leaf litter let some survive.`,
      slugs: [...colony, ...colonyEaters.slice(0, 3)].map((s) => s.slug),
    });
  }

  // Triops eat anything they can catch, tankmates and each other included.
  const triops = species.filter(isTriops);
  const triopsMates = species.filter((s) => !isTriops(s));
  if (triops.length > 0 && triopsMates.length > 0) {
    issues.push({
      level: "conflict",
      title: `${triops[0].common_name} need a tank of their own`,
      detail: `${triops[0].common_name} eat anything small enough to catch and get eaten by most fish, so they can't share with ${list(
        triopsMates.slice(0, 3).map((s) => s.common_name)
      )}. Keep them in a species-only tank.`,
      slugs: [...triops, ...triopsMates].map((s) => s.slug),
      fixes: [{ label: `Remove ${triops[0].common_name}`, type: "remove", slug: triops[0].slug }],
    });
  }

  // Semi-land crabs need somewhere dry to climb out.
  for (const c of species.filter(needsLand)) {
    issues.push({
      level: "caution",
      title: `${c.common_name} needs land`,
      detail: `${c.common_name} spends much of its time out of the water and will drown or escape without a dry area to climb onto. Set it up as a paludarium with a land side and a tight lid, not a tank filled to the top.`,
      slugs: [c.slug],
    });
  }

  // Plant eaters: a heads-up, not a problem. Plenty of people keep them with
  // tough plants (anubias, java fern) or no live plants at all.
  const plantEaters = species.filter((s) => s.plant_safe === false);
  if (plantEaters.length > 0) {
    issues.push({
      level: "note",
      title: plantEaters.length === 1 ? `${plantEaters[0].common_name} eats plants` : "Some of these eat plants",
      detail: `${list(plantEaters.map((s) => s.common_name))} ${
        plantEaters.length === 1 ? "tends" : "tend"
      } to eat or uproot live plants. Go with tough plants like anubias and java fern tied to wood or rock, or plan on an unplanted tank.`,
      slugs: plantEaters.map((s) => s.slug),
    });
  }

  // Temperament: always a caution at most. Aggression depends on the
  // individual fish and the setup, not a hard rule like tank size.
  const aggressive = species.filter(isAggressive);
  const semi = species.filter(isSemiAggressive);
  // Shrimp and snails are covered by the size checks above, not bullying.
  const peaceful = species.filter((s) => isPeaceful(s) && !isInvert(s));
  const small = g > 0 && g < 20;
  if (aggressive.length > 0 && peaceful.length > 0) {
    const hasBetta = aggressive.some((s) => /betta/i.test(s.common_name));
    let detail = `${list(aggressive.map((s) => s.common_name))} can bully peaceful fish like ${list(
      peaceful.slice(0, 4).map((s) => s.common_name)
    )}. Plenty of plants, hiding spots and broken sightlines help a lot.`;
    if (hasBetta)
      detail +=
        " Bettas vary by individual. Many live happily with calm tankmates, but have a backup plan in case yours doesn't.";
    if (small) detail += " In a tank this small there's little room to escape, so watch them closely early on.";
    issues.push({
      level: "caution",
      title: "Temperament to watch",
      detail,
      slugs: [...aggressive, ...peaceful].map((s) => s.slug),
    });
  } else if (semi.length > 0 && peaceful.length > 0 && (small || semi.length > 1)) {
    issues.push({
      level: "note",
      title: "Some attitude in the mix",
      detail: `${list(semi.map((s) => s.common_name))} can be pushy at feeding time or when claiming a spot. Usually fine with enough room and cover.`,
      slugs: semi.map((s) => s.slug),
    });
  }

  // Male bettas: one per tank, counting every betta variety together.
  const bettas = stock.filter(({ species: s }) => /betta/i.test(s.common_name) && !/female|sorority/i.test(s.common_name));
  const bettaCount = bettas.reduce((n, b) => n + b.qty, 0);
  if (bettaCount > 1) {
    issues.push({
      level: "conflict",
      title: bettas.length === 1 ? `More than one ${bettas[0].species.common_name}` : "More than one betta",
      detail: "Male bettas fight, often to the death. Keep one per tank unless they're fully divided.",
      slugs: bettas.map((b) => b.species.slug),
      fixes:
        bettas.length === 1
          ? [{ label: "Keep just one", type: "qty", slug: bettas[0].species.slug, qty: 1 }]
          : bettas.slice(1).map((b) => ({ label: `Remove ${b.species.common_name}`, type: "remove" as const, slug: b.species.slug })),
    });
  }

  // A betta with tankmates often works, but it's never a sure thing: some chase
  // bright or long-finned fish, some get nipped. Flag it as worth checking
  // (unless the temperament check above already said so), so a betta
  // community never scores as a no-caveats "Great match".
  const bettaHere = species.some((sp) => /betta/i.test(sp.common_name));
  const tankmates = fish.filter((sp) => !/betta/i.test(sp.common_name));
  const alreadyWarned = issues.some((i) => i.title === "Temperament to watch" && aggressive.some((a) => /betta/i.test(a.common_name)));
  if (bettaHere && tankmates.length > 0 && !alreadyWarned) {
    issues.push({
      level: "caution",
      title: "Bettas vary",
      detail: `Many bettas live peacefully with calm fish like ${list(tankmates.slice(0, 3).map((t) => t.common_name))}, but some chase tankmates and a few get their fins nipped. Watch the first weeks and have a backup plan, like a divider or a spare tank.`,
      slugs: species.filter((sp) => /betta/i.test(sp.common_name)).map((sp) => sp.slug),
    });
  }

  // Fish marked solitary and pushy usually fight their own kind.
  for (const { species: s, qty } of stock) {
    if (qty < 2 || norm(s.social) !== "solitary" || /betta/i.test(s.common_name)) continue;
    if (!isAggressive(s) && !isSemiAggressive(s)) continue;
    issues.push({
      level: "caution",
      title: `${s.common_name} is usually kept alone`,
      detail: `${s.common_name} tends to claim the tank and fight others of its kind. Keep one unless the tank is large, with plenty of cover to break up territories.`,
      slugs: [s.slug],
      fixes: [{ label: "Keep just one", type: "qty", slug: s.slug, qty: 1 }],
    });
  }

  // Bettas and gouramis are close relatives that claim the same space near the
  // surface; males especially flare at and fight each other.
  const bettaFish = species.filter((s) => /betta/i.test(s.common_name));
  const gouramis = species.filter((s) => /gourami/i.test(s.common_name));
  if (bettaFish.length > 0 && gouramis.length > 0) {
    issues.push({
      level: "caution",
      title: `${bettaFish[0].common_name} with ${list(gouramis.map((s) => s.common_name))}`,
      detail:
        "Bettas and gouramis are close relatives that both claim the space near the surface, and males often flare at and fight each other. Pick one or the other for a calm tank.",
      slugs: [...bettaFish, ...gouramis].map((s) => s.slug),
      fixes: [
        { label: `Remove ${bettaFish[0].common_name}`, type: "remove", slug: bettaFish[0].slug },
        ...gouramis.slice(0, 1).map((s) => ({ label: `Remove ${s.common_name}`, type: "remove" as const, slug: s.slug })),
      ],
    });
  }

  // Female bettas: with a male, or together as a sorority.
  const femaleBettas = stock.filter(({ species: s }) => /betta/i.test(s.common_name) && /female|sorority/i.test(s.common_name));
  const femaleCount = femaleBettas.reduce((n, b) => n + b.qty, 0);
  const maleCount = stock
    .filter(({ species: s }) => /betta/i.test(s.common_name) && !/female|sorority/i.test(s.common_name))
    .reduce((n, b) => n + b.qty, 0);
  if (femaleCount > 0 && maleCount > 0) {
    issues.push({
      level: "caution",
      title: "Male and female bettas together",
      detail:
        "A male betta chases and nips females nonstop, so they only share a tank briefly for breeding, with the female removed right after. Keep them in separate tanks.",
      slugs: stock.filter(({ species: s }) => /betta/i.test(s.common_name)).map(({ species: s }) => s.slug),
      fixes: femaleBettas.map((b) => ({ label: `Remove ${b.species.common_name}`, type: "remove" as const, slug: b.species.slug })),
    });
  } else if (femaleCount >= 2) {
    issues.push({
      level: "caution",
      title: "Betta sororities often go wrong",
      detail:
        "Female bettas can live together, but sororities often turn violent. If you try one, keep 5 or more in at least 20 gallons with dense plants, add them all at once, and have a spare tank ready.",
      slugs: femaleBettas.map((b) => b.species.slug),
    });
  }

  // Stocking + equipment
  const stocking = computeStocking(g, stock);
  // The smallest common tank size that brings the build under the "near" line.
  const biggestMin = Math.max(0, ...stock.map(({ species: s, qty }) => effectiveMinGal(s, qty) ?? 0));
  const roomyGal = g > 0 ? roomyTankSize(g, stocking.pct, biggestMin) : null;
  const sizeFix: IssueFix[] | undefined = roomyGal
    ? [{ label: `Try ${roomyGal} gallons`, type: "gallons", gallons: roomyGal }]
    : undefined;
  if (g > 0 && stocking.level === "over") {
    issues.push({
      level: "conflict",
      title: "Overstocked",
      detail: `You're well past a cautious stocking limit (about ${stocking.pct}%). Size up the tank or trim the list.`,
      fixes: sizeFix,
    });
  } else if (g > 0 && stocking.level === "near") {
    issues.push({
      level: "caution",
      title: "Heavily stocked",
      detail: `About ${stocking.pct}% of a cautious limit. Workable with strong filtration and steady water changes, but there's little room to add more.`,
      fixes: sizeFix,
    });
  }

  const messy = stock.some(({ species: s }) => MESSY_GROUPS.has(s.group_name ?? ""));
  // Coldwater: every fish has a known range and together they prefer it cool.
  const coldwater =
    temp.known.length > 0 &&
    temp.known.length === species.length &&
    !!temp.range &&
    temp.range.lo <= 66 &&
    temp.range.hi <= 76;
  const equipment = computeEquipment(g, stocking.pct, messy, temp.range, coldwater);

  // Order: conflicts, cautions, notes.
  const rank = { conflict: 0, caution: 1, note: 2 } as const;
  issues.sort((a, b) => rank[a.level] - rank[b.level]);

  const conflicts = issues.filter((i) => i.level === "conflict").length;
  const cautions = issues.filter((i) => i.level === "caution").length;
  const notes = issues.filter((i) => i.level === "note").length;
  // A real problem has to sink the score, not trim it: "61/100" for a
  // badly overstocked tank reads as "basically fine" to a beginner.
  let score = 100 - conflicts * 30 - cautions * 10 - notes * 2;
  if (conflicts > 0) score = Math.min(score, 49);
  // Anything to watch caps it at "Good match"; a crowded tank at "Workable".
  if (cautions > 0) score = Math.min(score, 85);
  if (g > 0 && stocking.pct >= 110) score = Math.min(score, 70);
  if (conflicts >= 2) score = Math.min(score, 25);
  if (g > 0 && stocking.pct > 150) score = Math.min(score, 25);
  else if (g > 0 && stocking.pct > STOCK_OVER_PCT) score = Math.min(score, 40);
  score = stock.length === 0 ? 0 : Math.max(5, Math.min(100, score));

  return {
    // Problems and the heater note read in °F with the °C alongside (lib/units).
    equipment: celsiusDeep(equipment),
    stocking,
    issues: celsiusDeep(issues),
    water: { temp: temp.range, ph: ph.range, gh: hardness.range },
    score,
  };
}

const rootOf = (s: Species) => s.parent_slug || s.slug;
const sameSpecies = (a: Species, b: Species) =>
  rootOf(a) === rootOf(b) ||
  rootOf(a) === b.slug ||
  rootOf(b) === a.slug ||
  (!!a.scientific_name && a.scientific_name === b.scientific_name && !/\bspp?\./.test(a.scientific_name));

/** Pairs in the tank that will interbreed. A note, not a conflict: they live together fine. */
export function crossIssues(species: Species[]): Issue[] {
  const out: Issue[] = [];
  for (let i = 0; i < species.length; i++) {
    for (let j = i + 1; j < species.length; j++) {
      const a = species[i], b = species[j];
      if (a.slug === b.slug) continue;
      if (sameSpecies(a, b)) {
        out.push({
          level: "note",
          title: `${a.common_name} and ${b.common_name} will interbreed`,
          detail: `They're color forms of the same species, so if they breed the young will be mixed and the colors fade over generations. Fine for a community tank; keep them apart if you want to breed true.`,
          slugs: [a.slug, b.slug],
        });
        continue;
      }
      const c = (a.crosses ?? []).find((x) => x.slug === rootOf(b) || x.slug === b.slug);
      if (c) {
        // A note: they live together fine; it only matters if you breed them.
        out.push({
          level: "note",
          title: `${a.common_name} and ${b.common_name} can crossbreed`,
          detail: `${c.note} Keep only one of them if you plan to breed.`,
          slugs: [a.slug, b.slug],
        });
      }
    }
  }
  return out;
}

export function scoreLabel(score: number, conflicts: number): string {
  if (conflicts > 0 && score <= 25) return "Big problems";
  if (conflicts > 0) return "Needs changes";
  if (score >= 90) return "Great match";
  if (score >= 75) return "Good match";
  if (score >= 55) return "Workable";
  return "Risky";
}

export type Suggestion = { species: Species; qty: number; why: string };

/**
 * How a fish would fit the current build if added at its usual group size:
 * "fits" adds no new problem, "watch" adds something to keep an eye on,
 * "clash" adds a real conflict. Null when there's nothing to compare against.
 */
export function fitOf(gallons: number, stock: StockItem[], sp: Species): "fits" | "watch" | "clash" | null {
  if (stock.length === 0 || stock.some((s) => s.species.slug === sp.slug)) return null;
  const count = (r: BuildResult, l: Issue["level"]) => r.issues.filter((i) => i.level === l).length;
  const base = buildTank(gallons, stock);
  const next = buildTank(gallons, [...stock, { species: sp, qty: Math.max(1, sp.min_group_size ?? 1) }]);
  if (count(next, "conflict") > count(base, "conflict")) return "clash";
  if (count(next, "caution") > count(base, "caution")) return "watch";
  return "fits";
}

/** The first new problem a fish would bring, for the search list ("Watch: may nip fins"). */
export function fitReason(gallons: number, stock: StockItem[], sp: Species): string | null {
  if (stock.length === 0) return null;
  const before = new Set(buildTank(gallons, stock).issues.map((i) => i.title));
  const next = buildTank(gallons, [...stock, { species: sp, qty: Math.max(1, sp.min_group_size ?? 1) }]);
  const added = next.issues.find((i) => i.level !== "note" && !before.has(i.title));
  return added?.title ?? null;
}

/**
 * Fish that would slot in without adding a single conflict or caution. Tries
 * each species at its minimum group size and keeps the ones the engine is
 * happy with, favoring the part of the tank that's still empty.
 */
export function suggestTankmates(
  gallons: number,
  stock: StockItem[],
  all: Species[],
  limit = 8
): Suggestion[] {
  if (!(gallons > 0) || stock.length === 0) return [];
  const base = buildTank(gallons, stock);
  const baseBad = base.issues.filter((i) => i.level !== "note").length;
  const chosen = new Set(stock.map((s) => s.species.slug));
  const zones = new Set(stock.map((s) => swimZone(s.species)));
  const types = new Set(stock.map((s) => norm(s.species.water_type)).filter(Boolean));
  const out: (Suggestion & { rank: number })[] = [];

  for (const sp of all) {
    if (chosen.has(sp.slug)) continue;
    if (sp.min_tank_gal != null && sp.min_tank_gal > gallons) continue;
    if (types.size && sp.water_type && !types.has(norm(sp.water_type))) continue;
    if (sp.temp_min_f == null || sp.max_size_in == null) continue; // not enough data to vouch for it
    if (/not recommended|expert/i.test(sp.suitability ?? "")) continue; // don't push hard or problem fish
    const qty = Math.max(1, sp.min_group_size ?? 1);
    const next = buildTank(gallons, [...stock, { species: sp, qty }]);
    const bad = next.issues.filter((i) => i.level !== "note").length;
    if (bad > baseBad) continue;
    if (next.stocking.pct >= STOCK_NEAR_PCT) continue;
    // Only vouch for a fish that leaves a comfortable shared temperature, so
    // goldfish don't get tropical fish that merely touch their top end.
    if (next.water.temp && next.water.temp.hi - next.water.temp.lo < 4) continue;
    const zone = swimZone(sp);
    const fillsGap = zone !== "all" && !zones.has(zone);
    const easy = /beginner|easy|common/i.test(sp.suitability ?? "");
    const newNotes = next.issues.length - base.issues.length;
    const pr = popularityRank(sp);
    const familiar = pr < 999 ? 30 - pr * 0.25 : 0;
    const rank = (fillsGap ? 40 : 0) + (easy ? 15 : 0) + familiar - newNotes * 10 + (isPeaceful(sp) ? 5 : 0);
    const why = fillsGap
      ? `Fills the ${zone === "mid" ? "middle" : zone} of the tank`
      : easy
      ? "Easy keeper, no conflicts"
      : "No conflicts with your fish";
    out.push({ species: sp, qty, why, rank });
  }

  out.sort((a, b) => b.rank - a.rank || a.species.common_name.localeCompare(b.species.common_name));
  // One per group so the list isn't ten kinds of tetra.
  const byGroup = new Set<string>();
  const picked: Suggestion[] = [];
  for (const s of out) {
    const key = s.species.group_name ?? s.species.slug;
    if (byGroup.has(key)) continue;
    byGroup.add(key);
    picked.push({ species: s.species, qty: s.qty, why: s.why });
    if (picked.length >= limit) break;
  }
  return picked;
}
