import { usPlaces } from "@/lib/stores/usPlaces";
import { normalise } from "@/lib/stores/search";

/**
 * Where a club roughly is, from the free-text city on its directory row
 * ("Sacramento area", "Gold River (Sacramento)", "Boston / Newton").
 * Good enough to sort clubs by distance; never shown as an address.
 */

// Regions people use that aren't a town name. Value: "town|ST".
const ALIASES: Record<string, string> = {
  "sf bay": "San Francisco|CA",
  bay: "San Francisco|CA",
  "minneapolis st paul": "Minneapolis|MN",
  "washington dc": "Washington|DC",
  "new york city": "New York City|NY",
  "ny nj ct": "New York City|NY",
  "nw arkansas": "Fayetteville|AR",
  "tri cities": "Kennewick|WA",
  "puget sound": "Tacoma|WA",
  "lehigh valley": "Allentown|PA",
  "delaware county": "Media|PA",
  "stark county": "Canton|OH",
  "san joaquin county": "Stockton|CA",
  "los angeles county": "Los Angeles|CA",
  "north san diego county": "Escondido|CA",
  delaware: "Wilmington|DE",
  galloway: "Absecon|NJ",
};

let index: Map<string, { lat: number; lng: number }> | null = null;

function places() {
  if (index) return index;
  index = new Map();
  for (const p of usPlaces()) {
    const key = `${normalise(p.name)}|${p.state}`;
    // First entry wins; GeoNames lists the main town before same-named spots.
    if (!index.has(key)) index.set(key, { lat: p.lat, lng: p.lng });
  }
  return index;
}

/** Strip the words around a town name: "Greater Seattle area" → "seattle". */
function clean(part: string): string {
  return normalise(part)
    .replace(/\b(greater|metro|area|region)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function lookup(name: string, state: string): { lat: number; lng: number } | null {
  if (!name) return null;
  const alias = ALIASES[name];
  if (alias) {
    const [town, st] = alias.split("|");
    return places().get(`${normalise(town)}|${st}`) ?? null;
  }
  const idx = places();
  return (
    idx.get(`${name}|${state}`) ??
    // "St. Louis" is "Saint Louis" in the list, and the other way round.
    idx.get(`${name.replace(/^st /, "saint ")}|${state}`) ??
    idx.get(`${name.replace(/^saint /, "st ")}|${state}`) ??
    idx.get(`${name.replace(/ county$/, "")}|${state}`) ??
    null
  );
}

export function clubPoint(city: string | null, state: string | null): { lat: number; lng: number } | null {
  if (!city || !state) return null;
  // The town itself first ("Gold River (Sacramento)" is Gold River, not downtown Sacramento),
  // each part of "Reno / Carson City", then the bracketed bigger city if the town isn't known.
  const inner = city.match(/\(([^)]+)\)/)?.[1];
  const outer = city.replace(/\([^)]*\)/g, " ");
  const tries = [...outer.split("/"), outer, ...(inner ? [inner] : [])];
  for (const t of tries) {
    const hit = lookup(clean(t), state);
    if (hit) return hit;
  }
  return null;
}
