import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/session";
import {
  POST_AD_PATH,
  SOCIETY_PATH,
  SOCIETY_SLUG,
} from "@/lib/config";

// The old paid marketplace is gone for good (every paid order has cleared and
// its pages were removed). Old links and bookmarks land somewhere useful:
// anything under /sell goes to posting a free ad, old order and checkout
// links go to the member's own ads.
const OLD_SELL_PATH = /^\/sell(\/.*)?$/;
const OLD_ORDER_PATH = /^\/(orders|checkout)(\/.*)?$/;

// /marketplace/:something used to be an old paid product page. That slot now
// belongs to state codes (/marketplace/ca), so anything in it that isn't a
// two-letter state is sent to the listing page of the same slug. The 17
// migrated products kept their original slugs, so their old links still land
// on the right listing.
const LEGACY_PRODUCT_PATH = /^\/marketplace\/([^/]+)\/?$/;

// The old multi-club pages (/clubs/discover, /new, /start) land on the Society's
// front door. /clubs itself and /clubs/<state> now belong to the club directory.
const LEGACY_CLUBS_PATH = /^\/clubs\/(discover|new|start)(\/.*)?$/;

// Inside the iPhone app (its user agent says "UAApp") the club page, which
// is where people join and pay dues, shows a plain "not in the app" page
// instead. Apple doesn't allow paying for memberships outside its own
// payment system from inside an app. The member area, awards and everything
// else work in the app as normal; officers' /c/:slug/admin is untouched.
const CLUB_PAY_PATH = /^\/c\/[^/]+\/?$/;
const IN_APP_MEMBERSHIP_PATH = "/app-membership";

// The Society's club-era award pages. Submissions now go through spawn logs
// and rulings through the judge's desk; the old forms would only lead to an
// error from the database. Deliberately NOT redirected: the club page itself
// (it holds the join form, so applicants must be able to reach it), /admin
// (dues and roster), and /awards/list (the species point list).
const SOCIETY_LEGACY_AWARDS: Record<string, string> = {
  [`/c/${SOCIETY_SLUG}/awards`]: "/society/leaderboard",
  [`/c/${SOCIETY_SLUG}/awards/submit`]: "/society/breeder/new",
  [`/c/${SOCIETY_SLUG}/awards/review`]: "/society/judge",
};

// Pages that need an account. Visiting one signed out goes to Log in with
// ?next= so the person lands back where they were headed afterwards. The
// pages still check for themselves; this only fixes where login returns to.
const SIGNED_IN_PATHS = [
  "/profile",
  "/notifications",
  "/messages",
  "/my/",
  "/account",
  "/admin",
  "/society/",
];

// A shop page: /stores/<slug>. Signed out, it's served from the saved copy
// at /stores-view/<slug>/<tab> (see that page for why). The ?tab= value
// becomes part of the address so each tab is saved separately.
const SHOP_PATH = /^\/stores\/([^/]+)\/?$/;
const SHOP_TABS = ["posts", "photos", "reviews", "about"];
const SHOP_CACHE_PATH = /^\/stores-view(\/([^/]+))?(\/([^/]+))?\/?$/;

function hasSession(request: NextRequest): boolean {
  return request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (CLUB_PAY_PATH.test(pathname) && /UAApp/.test(request.headers.get("user-agent") ?? "")) {
    const url = request.nextUrl.clone();
    url.pathname = IN_APP_MEMBERSHIP_PATH;
    url.search = "";
    return NextResponse.rewrite(url);
  }

  // Signed in, the front door is the feed.
  if (pathname === "/" && hasSession(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/feed";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (
    SIGNED_IN_PATHS.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(p + "/"))) &&
    !hasSession(request)
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  if (OLD_SELL_PATH.test(pathname) || OLD_ORDER_PATH.test(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = OLD_SELL_PATH.test(pathname) ? POST_AD_PATH : "/my/listings";
    url.search = "";
    return NextResponse.redirect(url, 308);
  }

  // The three below are for good, so they're permanent (308): Google moves
  // the old page's standing to the new one instead of keeping both.
  const societyTarget = SOCIETY_LEGACY_AWARDS[pathname.replace(/\/$/, "")];
  if (societyTarget) {
    const url = request.nextUrl.clone();
    url.pathname = societyTarget;
    return NextResponse.redirect(url, 308);
  }

  if (LEGACY_CLUBS_PATH.test(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = SOCIETY_PATH;
    url.search = "";
    return NextResponse.redirect(url, 308);
  }

  const legacy = pathname.match(LEGACY_PRODUCT_PATH);
  if (legacy && !/^[a-z]{2}$/i.test(legacy[1])) {
    const url = request.nextUrl.clone();
    url.pathname = `/listing/${legacy[1]}`;
    url.search = "";
    return NextResponse.redirect(url, 308);
  }

  // Nobody should land on the saved-copy address itself.
  const cacheHit = pathname.match(SHOP_CACHE_PATH);
  if (cacheHit) {
    const url = request.nextUrl.clone();
    const slug = cacheHit[2];
    const tab = cacheHit[4];
    url.pathname = slug ? `/stores/${slug}` : "/stores";
    url.search = slug && tab && tab !== "posts" ? `?tab=${tab}` : "";
    return NextResponse.redirect(url, 308);
  }

  const shop = pathname.match(SHOP_PATH);
  if (shop && !hasSession(request) && (request.method === "GET" || request.method === "HEAD")) {
    const raw = request.nextUrl.searchParams.get("tab") ?? "";
    const tab = SHOP_TABS.includes(raw) ? raw : "posts";
    const url = request.nextUrl.clone();
    url.pathname = `/stores-view/${shop[1]}/${tab}`;
    url.search = "";
    return NextResponse.rewrite(url);
  }

  // Signed-out visitors (and every search engine crawler) have no session to
  // refresh, so skip the round trip to Supabase and serve the page sooner.
  if (!hasSession(request)) return NextResponse.next();

  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Run on all routes except static files, image optimization, and the
     * favicon — those never need a session refresh.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
