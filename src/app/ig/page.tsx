import type { Metadata } from "next";
import { Smartphone, Wrench, TestTube, Tag, MapPin, GraduationCap, UserPlus, ChevronRight } from "lucide-react";
import { APP_STORE_URL } from "@/lib/config";
import IgLink from "./IgLink";

export const metadata: Metadata = {
  title: "Start here",
  description: "Free tools, classifieds and fish stores for fishkeepers. Tank Builder, Water Check, fish for sale near you and the free iPhone app.",
  robots: { index: false, follow: true },
  alternates: { canonical: "/ig" },
};

// Every link is tagged so Vercel Analytics shows what Instagram sends us.
const tag = (path: string) => `${path}${path.includes("?") ? "&" : "?"}utm_source=instagram&utm_medium=bio`;

const LINKS = [
  { href: tag("/tank-builder"), label: "Tank Builder", sub: "Will these fish get along? Find out in seconds", Icon: Wrench, tint: "from-sky-500/25 to-sky-500/5 border-sky-400/40", icon: "text-sky-300" },
  { href: tag("/water-check"), label: "Water Check", sub: "Type in your test results, see what's wrong", Icon: TestTube, tint: "from-cyan-500/25 to-cyan-500/5 border-cyan-400/40", icon: "text-cyan-300" },
  { href: tag("/marketplace"), label: "Fish for sale near you", sub: "Free classifieds from local hobbyists", Icon: Tag, tint: "from-emerald-500/25 to-emerald-500/5 border-emerald-400/40", icon: "text-emerald-300" },
  { href: tag("/stores?near=1"), label: "Fish stores near you", sub: "1,500+ stores mapped with hours and reviews", Icon: MapPin, tint: "from-violet-500/25 to-violet-500/5 border-violet-400/40", icon: "text-violet-300" },
  { href: tag("/courses"), label: "Free courses", sub: "Learn the hobby, earn a certificate", Icon: GraduationCap, tint: "from-amber-500/25 to-amber-500/5 border-amber-400/40", icon: "text-amber-300" },
];

/**
 * The link in the Instagram bio. One screen, big buttons, the app first.
 */
export default function InstagramLinksPage() {
  return (
    <main className="mx-auto max-w-md px-4 pb-16 pt-24">
      <div className="mb-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="mx-auto mb-3 h-20 w-20 rounded-full border border-white/10" />
        <h1 className="font-display text-3xl text-white">Underground Aquarium</h1>
        <p className="mt-1 text-sm text-ocean-300">The free home for fishkeepers 🐠</p>
      </div>

      {APP_STORE_URL && (
        <IgLink
          href={APP_STORE_URL}
          name="app"
          external
          className="mb-3 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-sky-400 px-4 py-4 text-ocean-950 shadow-lg shadow-sky-500/20 active:scale-[0.99]"
        >
          <Smartphone className="h-7 w-7 shrink-0" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[17px] font-bold">Get the free iPhone app</span>
            <span className="block text-xs font-medium opacity-80">Alerts when the fish you want is listed near you</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0" />
        </IgLink>
      )}

      <div className="space-y-3">
        {LINKS.map(({ href, label, sub, Icon, tint, icon }) => (
          <IgLink
            key={label}
            href={href}
            name={label}
            className={`flex items-center gap-3 rounded-2xl border bg-gradient-to-r px-4 py-3.5 active:scale-[0.99] ${tint}`}
          >
            <Icon className={`h-6 w-6 shrink-0 ${icon}`} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[16px] font-semibold text-white">{label}</span>
              <span className="block text-xs text-ocean-300">{sub}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-ocean-400" />
          </IgLink>
        ))}
      </div>

      <IgLink
        href={tag("/register")}
        name="join"
        className="mt-5 flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 py-3.5 text-[15px] font-semibold text-white active:scale-[0.99]"
      >
        <UserPlus className="h-5 w-5" /> Join free
      </IgLink>

      <p className="mt-6 text-center text-xs text-ocean-500">
        Android app coming soon · <a href="/" className="underline">undergroundaquarium.com</a>
      </p>
    </main>
  );
}
