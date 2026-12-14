import { tempF } from "@/lib/units";

/**
 * Search result titles and descriptions.
 *
 * Bing and Google cut titles at about 60 characters and descriptions at
 * about 160. Our layout added " | Underground Aquarium" to every title, which
 * pushed the words people actually search for past the cut. Bing Webmaster
 * Tools also flagged many descriptions as too short (Dec 2026).
 */

const BRAND = " | Underground Aquarium";
const MAX_TITLE = 60;
const MAX_DESCRIPTION = 158;

/** A page title that keeps the brand only when it still fits on one result line. */
export function pageTitle(title: string): { absolute: string } {
  return { absolute: title.length + BRAND.length <= MAX_TITLE ? `${title}${BRAND}` : title };
}

/**
 * Fit text into a search snippet without cutting a word in half: end on the
 * last full sentence that fits, or failing that the last whole word.
 */
export function fitDescription(text: string, max = MAX_DESCRIPTION): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const sentenceEnd = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  // End on a sentence only if little is lost; otherwise keep more words.
  if (sentenceEnd >= max - 40) return cut.slice(0, sentenceEnd + 1);
  const word = cut.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[\s,;:(-]+$/, "");
  return `${word}…`;
}

/** The first candidate that fits, so a long shop name drops the extras instead of getting cut. */
export function firstThatFits(candidates: string[], max = MAX_DESCRIPTION): string {
  return candidates.find((c) => c.length <= max) ?? fitDescription(candidates[candidates.length - 1], max);
}

type SpeciesCare = {
  common_name: string;
  min_tank_gal?: number | null;
  temp_min_f?: number | null;
  temp_max_f?: number | null;
  ph_min?: number | null;
  ph_max?: number | null;
  max_size_in?: number | null;
};

const n = (v: number | null | undefined) => (v == null || Number.isNaN(Number(v)) ? null : String(Number(Number(v).toFixed(1))));

/**
 * A species snippet that answers the search before the click: the care
 * numbers first (straight from the species data, so it never disagrees with
 * the page), then the page's own summary.
 */
export function speciesDescription(s: SpeciesCare, summary: string | null): string {
  const facts: string[] = [];
  const tank = n(s.min_tank_gal);
  if (tank) facts.push(`${tank}+ gallon tank`);
  const temp = tempF(s.temp_min_f, s.temp_max_f);
  if (temp) facts.push(temp);
  const lo = n(s.ph_min), hi = n(s.ph_max);
  if (lo && hi) facts.push(lo === hi ? `pH ${lo}` : `pH ${lo}-${hi}`);
  const size = n(s.max_size_in);
  if (size) facts.push(`grows to ${size} in`);

  const parts: string[] = [];
  if (facts.length) parts.push(`${s.common_name} care: ${facts.join(", ")}.`);
  if (summary) parts.push(summary.trim().replace(/([^.!?])$/, "$1."));
  if (!parts.length) {
    return `${s.common_name} care guide: tank size, water parameters, temperament, diet and tankmates, from fishkeepers at Underground Aquarium.`;
  }
  // Short ones get a nudge toward what else is on the page.
  const text = parts.join(" ");
  return fitDescription(text.length < 110 ? `${text} Tankmates, diet and the full care guide inside.` : text);
}
