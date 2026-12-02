// ============================================================
// SITE MODE SWITCHES
//
// Underground Aquarium is a FREE classifieds site. The old paid
// marketplace was removed in Dec 2026 (all its orders had closed).
//
// The types are written as `: boolean` on purpose. Without that,
// TypeScript narrows the value to the literal `false` and then
// complains that every `if` checking it is always false.
// ============================================================

// Society dues. The one paid thing on the site: membership in the
// Underground Aquarium Society, collected through Stripe Connect.
// (The constant keeps its old name because the dues tables, RPCs and
// API routes underneath are still the club machinery — the Society is
// simply the only tenant now.)
export const CLUB_DUES_ENABLED: boolean = true;

// ============================================================
// THE SOCIETY
//
// undergroundaquarium.com used to host many clubs. It now IS one
// society, national, with no chapters. These constants are the single
// source of truth for its name and where it lives.
// ============================================================

export const SOCIETY_NAME = "Underground Aquarium Society";
export const SOCIETY_SHORT_NAME = "the Society";

// The row in `clubs` that is the Society. Its member area is /c/<slug>.
export const SOCIETY_SLUG = "underground-aquarium-society";

// The public front door people are linked to from nav, footer and home.
export const SOCIETY_PATH = "/society";

// The Society's member area. Its own route tree with a side nav, rather than
// the generic club page — non-members who land here are sent to SOCIETY_PATH.
export const SOCIETY_HOME_PATH = "/society/home";

// The generic club page for the Society. Still reachable, and still where the
// awards submit/review flows live, but no longer the front door.
export const SOCIETY_CLUB_PATH = `/c/${SOCIETY_SLUG}`;

// ============================================================
// BUILD-ORDER SWITCHES
//
// These exist so a half-built feature never shows a button that
// goes nowhere. Each one flips to true in the step that ships it.
// ============================================================

// On-site buyer/seller messaging. Shipped in Step 5.
export const MESSAGING_ENABLED: boolean = true;

// The /my/listings manager: publish, renew, mark sold, edit, delete.
// Shipped in Step 6.
// App store links. Leave a link empty until that store approves the app.
// The home page "Download our app" section stays hidden while both are empty;
// once one is filled in it shows that store's badge, with "coming soon" for
// the other until its link is added too.
export const APP_STORE_URL = "https://apps.apple.com/us/app/underground-aquarium/id6838456811";
export const GOOGLE_PLAY_URL = "";

export const MY_LISTINGS_ENABLED: boolean = true;

// ============================================================
// FREE CLASSIFIEDS SETTINGS
// ============================================================

// Where "sell something" sends people now that listings are free.
export const POST_AD_PATH = "/post";

// How long a free classified ad stays up before it expires.
// Mirrors the 45-day default in the listings table.
export const LISTING_LIFETIME_DAYS = 45;

// Nov 2026: ads don't expire for now; they stay up until the seller marks
// them sold or deletes them. Expiry is pushed out to NO_EXPIRY_DATE instead of
// removed, so every "still live?" check across the site keeps working.
// Turning this back on also needs the listings.expires_at default reset in SQL.
export const LISTINGS_EXPIRE = false;
export const NO_EXPIRY_DATE = "2099-12-31T00:00:00.000Z";

/** The expiry date to save when an ad is published, reposted or bumped. */
export function listingExpiresAt(): string {
  return LISTINGS_EXPIRE ? new Date(Date.now() + LISTING_LIFETIME_DAYS * 86400000).toISOString() : NO_EXPIRY_DATE;
}

// ============================================================
// LEGACY PAID SETTINGS
//
// Still read by the Society dues checkout.
// They have no effect on free classified listings.
// ============================================================

// The platform takes nothing. Underground Aquarium is free to use:
// no listing fees, no commission, no cut of Society dues.
// Kept as a constant only because the Society dues checkout still
// reads it.
export const PLATFORM_FEE_PERCENT = 0;

