/**
 * Teen accounts. Members give a birth year once (AgeGate). Under 18, the
 * Classifieds and Forums are read-only: they can browse and read, not post,
 * reply or contact sellers. Under 13 can't use the site (US COPPA).
 * Ages are by birth year, so an account turns full at the start of the year
 * the member turns 18.
 */
export const ADULT_AGE = 18;
export const MIN_AGE = 13;

/** Only accounts made from here on are asked their birth year. Older accounts keep full access, unchanged. */
export const AGE_ASK_FROM = "2026-11-30T23:45:00Z";

export function ageFromYear(birthYear: number | null | undefined, now = new Date()): number | null {
  if (!birthYear) return null;
  return now.getFullYear() - birthYear;
}

export function isTeenYear(birthYear: number | null | undefined): boolean {
  const age = ageFromYear(birthYear);
  return age !== null && age < ADULT_AGE;
}

export const TEEN_READ_ONLY =
  "Posting in the Classifieds and Forums opens up when you turn 18. You can still browse and read everything, and the Teen Lounge in Forums is yours to post in now.";

export const TEEN_AUCTIONS = "Bidding and selling in club auctions opens up when you turn 18. You can still look at every lot.";

/** Forum category slug for the Teen Lounge: under 18 and admins only, and the one forum teens can post in. */
export const TEEN_LOUNGE = "teens";
