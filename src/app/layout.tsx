import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import AgeGate from "@/components/AgeGate";
import UpdateWatcher from "@/components/UpdateWatcher";
import { BUILD_SHA } from "@/lib/version";
import NotInAdmin from "@/components/layout/NotInAdmin";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import BottomNav from "@/components/layout/BottomNav";
import Bubbles from "@/components/Bubbles";
import DailyHeartbeat from "@/components/DailyHeartbeat";
import TrophySync from "@/components/trophies/TrophySync";
import SiteAnalytics from "@/components/SiteAnalytics";
import NavProgress from "@/components/NavProgress";
import PullToRefresh from "@/components/app/PullToRefresh";
import GetAppBanner from "@/components/app/GetAppBanner";
import AppSession from "@/components/app/AppSession";
import AppPush from "@/components/app/AppPush";
import AppReviewPrompt from "@/components/app/AppReviewPrompt";
import AppBadge from "@/components/app/AppBadge";
import AppDownloads from "@/components/app/AppDownloads";

// Fonts are self-hosted from src/app/fonts and served from our own domain, so the
// page never waits on Google Fonts, and a build can't fail because Google Fonts
// was slow to answer. Every file listed here downloads on every page, so list only
// the weights the site uses.
const display = localFont({
  src: [
    { path: "./fonts/cinzel-decorative-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/cinzel-decorative-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-cinzel",
});
const body = localFont({
  src: [
    { path: "./fonts/crimson-pro-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/crimson-pro-latin-600-normal.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  variable: "--font-crimson",
});
const mono = localFont({
  src: [
    { path: "./fonts/jetbrains-mono-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/jetbrains-mono-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
  display: "swap",
  variable: "--font-jetbrains",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#020b18",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.undergroundaquarium.com"),
  title: {
    default: "Buy, Sell & Trade Aquarium Fish Near You | Underground Aquarium",
    // Two words, the way people search for us.
    template: "%s | Underground Aquarium",
  },
  description:
    "Free local classifieds for aquarium keepers. Buy, sell and trade live fish, shrimp, snails, plants, coral, tanks and gear with people near you. No fees, no commission.",
  keywords: ["aquarium classifieds", "buy fish near me", "sell aquarium fish", "aquarium fish for sale", "aquatic plants for sale", "shrimp for sale", "aquarium trade"],
  // No title, description or url here on purpose: every page's own title and
  // description fill those in, so a shared link shows what was shared rather
  // than the homepage. Pages with a picture of their own set it with shareMeta().
  openGraph: {
    siteName: "Underground Aquarium",
    type: "website",
    locale: "en_US",
    images: [
      {
        url: "/api/share-card?path=%2F",
        width: 1200,
        height: 630,
        alt: "Underground Aquarium: local fish stores, free classifieds and tools for fishkeepers",
      },
    ],
  },
  // The picture comes from openGraph, so a page's own picture shows on X too.
  twitter: {
    card: "summary_large_image",
  },
  robots: { index: true, follow: true },
};

// Tells Google who we are, so a search for "underground aquarium" finds us
// and the result shows our name instead of the bare domain.
const SITE_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": "https://www.undergroundaquarium.com/#website",
    name: "Underground Aquarium",
    alternateName: ["UndergroundAquarium", "UndergroundAquarium.com"],
    url: "https://www.undergroundaquarium.com/",
  },
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": "https://www.undergroundaquarium.com/#organization",
    name: "Underground Aquarium",
    url: "https://www.undergroundaquarium.com/",
    logo: "https://www.undergroundaquarium.com/icon-512.png",
  },
];

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      // The site scrolls smoothly (globals.css). This tells Next to jump, not glide, to the
      // top when opening a new page; otherwise the glide gets cut off as the page draws
      // and some pages open slightly scrolled down.
      data-scroll-behavior="smooth"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
    >
      <body>
        {/* Google Translate and some browser extensions rewrite page text behind
            React's back. When React then updates that spot it crashes with
            "insertBefore / removeChild: not a child of this node". This makes those
            two calls skip quietly instead of taking the whole page down. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){if(typeof Node!=='function'||!Node.prototype)return;var r=Node.prototype.removeChild;Node.prototype.removeChild=function(c){if(c.parentNode!==this)return c;return r.apply(this,arguments)};var i=Node.prototype.insertBefore;Node.prototype.insertBefore=function(n,ref){if(ref&&ref.parentNode!==this)return n;return i.apply(this,arguments)}})()",
          }}
        />
        {/* Inside the iPhone app, tag the page before it paints so anything
            marked web-only (dues and payment) never flashes on screen. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              // Links to our own pages that open "in a new tab" would jump out to Safari
              // from the app, so inside the app they open in place instead.
              "if(/UAApp/.test(navigator.userAgent)){document.documentElement.classList.add('in-app');document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[target=\"_blank\"]');if(a&&a.origin===location.origin)a.removeAttribute('target')},true)}",
          }}
        />
        {/* Mark the page as signed in before it paints, so things held back for
            signed-out visitors (the space for the Join card) never show to members.
            Looks only; every real check still happens on the server. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "if(/(^|; )sb-[^=]*auth-token/.test(document.cookie))document.documentElement.classList.add('has-session')",
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSON_LD) }}
        />
        <NavProgress />
        <NotInAdmin><Bubbles /></NotInAdmin>
        <DailyHeartbeat />
        <TrophySync />
        <NotInAdmin><Navbar /></NotInAdmin>
        <PullToRefresh />
        <AppSession />
        <AppPush />
        <AppReviewPrompt />
        <AppBadge />
        <AppDownloads />
        {/* Full screen (the iPhone app, or saved to the home screen) the page starts
            under the phone's clock. The fixed header grows by that much, so the
            page moves down by the same amount. Zero in a normal browser. */}
        <div aria-hidden className="h-[env(safe-area-inset-top)]" />
        <div id="content">{children}</div>
        <NotInAdmin><Footer /></NotInAdmin>
        <NotInAdmin><BottomNav /></NotInAdmin>
        <NotInAdmin><GetAppBanner /></NotInAdmin>
        <SiteAnalytics />
        <AgeGate />
        <UpdateWatcher build={BUILD_SHA} />
      </body>
    </html>
  );
}
