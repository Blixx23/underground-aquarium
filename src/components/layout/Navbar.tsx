"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AppBackButton from "@/components/layout/AppBackButton";
import {
  Menu,
  X,
  Fish,
  ChevronDown,
  LogOut,
  BellRing,
  ClipboardList,
  Trophy,
  Settings,
  Newspaper,
  Search,
  Heart,
  Users,
} from "lucide-react";
import {
  MessagesSquare,
  CalendarDays,
  GraduationCap,
  BookOpen,
  Wrench,
  TestTube,
  Info,
  MapPin,
  Crown,
  Tag,
  Sprout,
  LifeBuoy,
  Store,
  ChevronRight,
} from "lucide-react";
import Avatar from "@/components/profile/Avatar";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { CLUB_DIRECTORY_PUBLIC, CLUBS_NEAR_ME_PATH } from "@/lib/clubs/flags";
import NotificationBell from "./NotificationBell";
import MessageBell from "./MessageBell";
import SearchModal, { openSiteSearch } from "@/components/search/SearchModal";
import { useMyShops } from "@/lib/hooks/useMyShops";
import {
  MY_LISTINGS_ENABLED,
  POST_AD_PATH,
  SOCIETY_PATH,
  SOCIETY_SLUG,
} from "@/lib/config";

type NavChild = {
  label: string;
  href: string;
  /** Marks the Society so it can wear its own colour in both menus. */
  society?: boolean;
  /** Small heading this link sits under in a dropdown. */
  group?: string;
};

type NavItem = {
  label: string;
  href?: string;
  society?: boolean;
  /** A short dropdown (one column, under the item) instead of the wide More panel. */
  compact?: boolean;
  children?: NavChild[];
};

const nav: NavItem[] = [
  { label: "Feed", href: "/feed" },
  { label: "Forums", href: "/forums" },
  { label: "Classifieds", href: "/marketplace" },
  { label: "Shops Near Me", href: "/stores?near=1" },
  { label: "The Society", href: SOCIETY_PATH, society: true },
  {
    label: "More",
    children: [
      { label: "Events", href: "/events", group: "Community" },
      { label: "All Fish Stores", href: "/stores", group: "Community" },
      { label: "Fish Species", href: "/species", group: "Learn" },
      { label: "Courses", href: "/courses", group: "Learn" },
      { label: "Glossary", href: "/glossary", group: "Learn" },
      { label: "Breeding Guides", href: "/breeding", group: "Learn" },
      { label: "Tank Builder", href: "/tank-builder", group: "Tools" },
      { label: "Water Check", href: "/water-check", group: "Tools" },
      { label: "Help Center", href: "/help", group: "Help" },
    ],
  },
];

/** The phone menu: places on the site, not things about you. */
// Desktop "More" menu: same group colors and icons as the phone menu.
const GROUP_TINT: Record<string, string> = {
  Community: "text-violet-300",
  Learn: "text-amber-300",
  Tools: "text-sky-300",
  "Near you": "text-emerald-300",
};
const MORE_ICONS: Record<string, typeof Fish> = {
  "/events": CalendarDays,
  "/trophies": Trophy,
  "/stores": MapPin,
  "/stores?near=1": Store,
  "/clubs?near=1": Users,
  [SOCIETY_PATH]: Crown,
  "/species": Fish,
  "/courses": GraduationCap,
  "/glossary": BookOpen,
  "/breeding": Sprout,
  "/tank-builder": Wrench,
  "/water-check": TestTube,
};

// The phone menu, grouped so things are easy to find instead of one big grid.
const EXPLORE_GROUPS = [
  {
    title: "Buy & sell",
    tint: "text-emerald-300",
    links: [
      { href: "/marketplace", label: "Classifieds", sub: "Fish, plants and gear for sale", Icon: Tag },
      { href: "/stores?near=1", label: "Shops Near Me", sub: "Local fish stores", Icon: MapPin },
    ],
  },
  {
    title: "Tools",
    tint: "text-sky-300",
    links: [
      { href: "/tank-builder", label: "Tank Builder", sub: "Plan a tank that works", Icon: Wrench },
      { href: "/water-check", label: "Water Check", sub: "Read your test results", Icon: TestTube },
    ],
  },
  {
    title: "Learn",
    tint: "text-amber-300",
    links: [
      { href: "/courses", label: "Courses", sub: "Free lessons and certificates", Icon: GraduationCap },
      { href: "/species", label: "Fish Species", sub: "Care guides", Icon: Fish },
      { href: "/breeding", label: "Breeding Guides", sub: "Breed it, get certified", Icon: Sprout },
      { href: "/glossary", label: "Glossary", sub: "Hobby terms explained", Icon: BookOpen },
    ],
  },
  {
    title: "Community",
    tint: "text-violet-300",
    links: [
      { href: "/forums", label: "Forums", sub: "Ask questions, share tanks", Icon: MessagesSquare },
      { href: "/events", label: "Events", sub: "Meetups, swaps and auctions", Icon: CalendarDays },
    ],
  },
];

export default function Navbar() {
  const pathname = usePathname() || "/";
  const [scrolled, setScrolled] = useState(false);

  /** Is this the section you're looking at right now? */
  function onSection(href?: string): boolean {
    if (!href) return false;
    const base = href.split("?")[0];
    if (base === "/") return pathname === "/";
    if (base === "/feed") return pathname === "/feed" || pathname.startsWith("/feed/");
    if (base === "/marketplace") {
      return ["/marketplace", "/listings", "/listing", "/post"].some(
        (p) => pathname === p || pathname.startsWith(p + "/")
      );
    }
    if (base === "/clubs") {
      // The directory and any local club's page (the Society's own pages are under More).
      return (
        pathname === "/clubs" ||
        pathname.startsWith("/clubs/") ||
        (pathname.startsWith("/c/") && !pathname.startsWith(`/c/${SOCIETY_SLUG}`))
      );
    }
    if (base === SOCIETY_PATH) {
      // Only the Society's own club pages count; local clubs aren't "The Society".
      return pathname.startsWith("/society") || pathname.startsWith(`/c/${SOCIETY_SLUG}`);
    }
    return pathname === base || pathname.startsWith(base + "/");
  }
  const [open, setOpen] = useState(false);
  // Shop owners get their dashboard one tap away, in emerald.
  const myShops = useMyShops();
  const hasShop = myShops.shops.length > 0;
  const onShop = pathname.startsWith("/my/shops");

  // Only one phone menu at a time: opening this one closes the bottom bar's
  // Create sheet, and tapping anything on the bottom bar closes this one.
  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener("ua:close-top-menu", close);
    return () => window.removeEventListener("ua:close-top-menu", close);
  }, []);

  // A new page always starts with the menu shut.
  useEffect(() => setOpen(false), [pathname]);

  // While the phone menu is open it owns the screen: the page behind it
  // doesn't scroll, and the menu covers the bottom bar cleanly instead of
  // the two showing through each other.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function toggleMenu() {
    if (!open) window.dispatchEvent(new Event("ua:close-bottom-sheet"));
    setOpen(!open);
  }

  const [dropdown, setDropdown] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function openDropdown(label: string) {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setDropdown(label);
  }

  function scheduleClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setDropdown(null), 150);
  }

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  // --- Auth state ---
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20);
    handler(); // a page restored mid-scroll starts in the right state
    window.addEventListener("scroll", handler, { passive: true });
    return () => window.removeEventListener("scroll", handler);
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, [supabase]);

  // The signed-in person's public face: real name, handle and photo.
  const [me, setMe] = useState<{
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
    is_admin?: boolean | null;
  } | null>(null);
  // Society members in good standing wear the gold ring here too.
  const [inSociety, setInSociety] = useState(false);
  useEffect(() => {
    if (!user) {
      setMe(null);
      setInSociety(false);
      return;
    }
    let live = true;
    supabase
      .from("profiles")
      .select("full_name, username, avatar_url, is_admin")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (live) setMe(data ?? null);
      });
    supabase.rpc("society_members_among", { p_users: [user.id] }).then(({ data }) => {
      if (live) setInSociety(Array.isArray(data) && data.length > 0);
    });
    return () => {
      live = false;
    };
  }, [supabase, user]);

  // While the club build is hidden, only admins see it in the menu. Then: one "Near Me" for
  // shops and clubs in place of Shops Near Me and The Society (the Society moves under More).
  const clubsOn = CLUB_DIRECTORY_PUBLIC || !!me?.is_admin;
  const navItems: NavItem[] = clubsOn
    ? nav.flatMap((item): NavItem[] => {
        if (item.href === "/stores?near=1") {
          return [
            {
              label: "Near Me",
              compact: true,
              children: [
                { label: "Fish Stores", href: "/stores?near=1", group: "Near you" },
                { label: "Clubs", href: CLUBS_NEAR_ME_PATH, group: "Near you" },
              ],
            },
          ];
        }
        // One lookup item covers clubs now, so The Society's spot goes away (it moves under More).
        if (item.society) return [];
        if (item.label === "More" && item.children) {
          return [{ ...item, children: [{ label: "The Society", href: SOCIETY_PATH, group: "Community" }, ...item.children] }];
        }
        return [item];
      })
    : nav;

  const displayName =
    me?.full_name?.trim() ||
    me?.username ||
    (user?.user_metadata?.username as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Account";
  const publicHref = me?.username ? `/u/${me.username}` : "/profile";

  async function handleSignOut() {
    await supabase.auth.signOut();
    setUser(null);
    setOpen(false);
    // A full page load, not router.push: the in-app router keeps pages it
    // rendered while you were signed in (including "/" redirecting to your
    // feed), and would show them again. replace() also keeps the Back button
    // from returning to a signed-in page.
    // In the iPhone app, back to the welcome screen rather than the homepage.
    window.location.replace(/UAApp/.test(navigator.userAgent) ? "/start" : "/");
  }

  return (
    <header
      id="site-header"
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-500",
        // Always a solid backing, so page content never shows through the
        // nav. It only tightens up once you start scrolling.
        scrolled
          ? "bg-ocean-950/95 backdrop-blur-xl border-b border-ocean-800/50 py-3"
          : "bg-ocean-950/90 backdrop-blur-xl border-b border-transparent py-5",
        // Phone menu open: fully solid so nothing behind it (page or bottom bar) shows through.
        open && "!bg-ocean-950"
      )}
    >
      {/* Room for the phone's clock and battery when the site runs full screen
          (the iPhone app, or saved to the home screen). Zero in a normal browser. */}
      <div aria-hidden className="h-[env(safe-area-inset-top)]" />
      <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
        <div className="flex items-center">
        <AppBackButton />
        {/* Logo */}
        <Link href={user ? "/feed" : "/"} className="flex items-center gap-3 group">
          <div className="relative w-10 h-10">
            <div className="absolute inset-0 rounded-full bg-ocean-600/30 group-hover:bg-ocean-500/40 transition-all duration-300 animate-glow-pulse" />
            <div className="relative z-10 flex items-center justify-center w-full h-full">
              <Fish className="w-5 h-5 text-ocean-300 group-hover:text-ocean-200 transition-colors" />
            </div>
          </div>
          <div>
            <span
              className="block text-sm font-display text-ocean-200 tracking-[0.15em] leading-none group-hover:text-white transition-colors"
              style={{ fontFamily: "var(--font-display)" }}
            >
              UNDERGROUND
            </span>
            <span
              className="block text-xs tracking-[0.3em] text-ocean-400 group-hover:text-ocean-300 transition-colors"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              AQUARIUM
            </span>
          </div>
        </Link>
        </div>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {navItems.map((item) =>
            item.children ? (
              <div
                key={item.label}
                className="relative"
                onMouseEnter={() => openDropdown(item.label)}
                onMouseLeave={scheduleClose}
              >
                <button
                  className={cn(
                    "relative flex items-center gap-1 px-3 py-2 text-sm tracking-wide transition-colors font-body",
                    item.children.some((c) => onSection(c.href))
                      ? "text-white"
                      : "text-ocean-300 hover:text-white"
                  )}
                >
                  {item.label}
                  <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                  {item.children.some((c) => onSection(c.href)) && (
                    <span className="absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-ocean-300" />
                  )}
                </button>
                {dropdown === item.label && (
                  <div className={cn("absolute top-full pt-2", item.compact ? "left-0" : "right-0")}>
                    <div
                      className={cn(
                        "rounded-xl border border-ocean-700/50 bg-ocean-900/95 shadow-2xl shadow-ocean-950/80 backdrop-blur-xl",
                        item.compact ? "w-56 p-2" : "w-[36rem] p-4"
                      )}
                    >
                      {/* Three columns of places; Help sits on its own row underneath so it never lands in a stray gap. */}
                      <div className={cn("grid gap-4", item.compact ? "grid-cols-1" : "grid-cols-3")}>
                        {[...new Set(item.children.map((c) => c.group ?? ""))]
                          .filter((g) => g !== "Help")
                          .map((g) => (
                            <div key={g}>
                              {g && (
                                <p className={cn("mb-1.5 px-2 font-mono text-[10px] uppercase tracking-widest", GROUP_TINT[g] ?? "text-ocean-500")}>{g}</p>
                              )}
                              {item.children!.filter((c) => (c.group ?? "") === g).map((child) => (
                                <Link
                                  key={child.href}
                                  href={child.href}
                                  onClick={() => setDropdown(null)}
                                  className={cn(
                                    "flex items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-ocean-800/60 hover:text-white",
                                    onSection(child.href) ? "bg-ocean-800/60 text-white" : "text-ocean-200"
                                  )}
                                >
                                  {(() => {
                                    const Icon = MORE_ICONS[child.href];
                                    return Icon ? <Icon className={cn("h-4 w-4 shrink-0", GROUP_TINT[g] ?? "text-ocean-400")} /> : null;
                                  })()}
                                  {child.label}
                                </Link>
                              ))}
                            </div>
                          ))}
                      </div>
                      {item.children.some((c) => c.group === "Help") && (
                        <div className="mt-3 flex items-center gap-1 border-t border-ocean-800/70 pt-3">
                          {item.children!.filter((c) => c.group === "Help").map((child) => (
                            <Link
                              key={child.href}
                              href={child.href}
                              onClick={() => setDropdown(null)}
                              className={cn(
                                "inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-ocean-800/60 hover:text-white",
                                onSection(child.href) ? "bg-ocean-800/60 text-white" : "text-ocean-300"
                              )}
                            >
                              <LifeBuoy className="h-4 w-4" /> {child.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                key={item.href}
                href={item.href!}
                aria-current={onSection(item.href) ? "page" : undefined}
                className={cn(
                  "relative whitespace-nowrap px-3 py-2 text-sm tracking-wide transition-colors font-body",
                  item.society
                    ? onSection(item.href)
                      ? "text-amber-200"
                      : "text-amber-300/70 hover:text-amber-200"
                    : onSection(item.href)
                      ? "text-white"
                      : "text-ocean-300 hover:text-white"
                )}
              >
                {item.label}
                {/* The lit bar under the section you're in. */}
                {onSection(item.href) && (
                  <span
                    className={cn(
                      "absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full",
                      item.society ? "bg-amber-300" : "bg-ocean-300"
                    )}
                  />
                )}
              </Link>
            )
          )}
        </nav>

        {/* CTA Buttons */}
        <div className="hidden md:flex items-center gap-3">
          <button
            type="button"
            onClick={openSiteSearch}
            aria-label="Search the site"
            title="Search (Ctrl+K)"
            className="p-2 text-ocean-300 transition-colors hover:text-white"
          >
            <Search className="w-4 h-4" />
          </button>
          {user && hasShop && (
            <Link
              href={myShops.href}
              title={myShops.label}
              aria-label={
                myShops.unanswered > 0
                  ? `${myShops.label}, ${myShops.unanswered} review${myShops.unanswered === 1 ? "" : "s"} to answer`
                  : myShops.label
              }
              className={cn(
                "relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors",
                onShop
                  ? "border-emerald-400/70 bg-emerald-500/25 text-white"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400/70 hover:bg-emerald-500/20 hover:text-white"
              )}
            >
              <Store className="h-4 w-4" />
              {myShops.unanswered > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 text-[11px] font-semibold leading-none text-ocean-950 ring-2 ring-ocean-950">
                  {myShops.unanswered > 9 ? "9+" : myShops.unanswered}
                </span>
              )}
            </Link>
          )}
          <NotificationBell />
          {user ? (
            <>
              <MessageBell />
              <div
                className="relative"
                onMouseEnter={() => openDropdown("__account")}
                onMouseLeave={scheduleClose}
              >
                <button
                  type="button"
                  onClick={() => setDropdown(dropdown === "__account" ? null : "__account")}
                  className="flex items-center gap-2 py-1.5 pl-2 pr-3 text-sm text-ocean-200 hover:text-white transition-colors"
                  aria-haspopup="menu"
                  aria-label="Your account"
                  aria-expanded={dropdown === "__account"}
                >
                  <Avatar name={displayName} src={me?.avatar_url ?? null} society={inSociety} size={30} />
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {dropdown === "__account" && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1 w-60 rounded-xl border border-ocean-800/70 bg-ocean-950/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur"
                  >
                    <Link
                      href={publicHref}
                      onClick={() => setDropdown(null)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-white/5"
                    >
                      <Avatar name={displayName} src={me?.avatar_url ?? null} society={inSociety} size={36} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-white">{displayName}</span>
                        <span className="block text-xs text-ocean-400">View your profile</span>
                      </span>
                    </Link>
                    <div className="my-1 h-px bg-ocean-800/70" />
                    {hasShop && (
                      <>
                        <Link
                          href={myShops.href}
                          onClick={() => setDropdown(null)}
                          className="flex items-center gap-2.5 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-100 hover:bg-emerald-500/20 hover:text-white"
                        >
                          <Store className="w-4 h-4 text-emerald-300" />
                          <span className="min-w-0 flex-1 truncate">
                            {myShops.shops.length === 1 ? myShops.shops[0].name : "My shops"}
                          </span>
                          {myShops.unanswered > 0 && (
                            <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-semibold text-ocean-950">
                              {myShops.unanswered}
                            </span>
                          )}
                        </Link>
                        <div className="my-1 h-px bg-ocean-800/70" />
                      </>
                    )}
                    {[
                      { href: "/profile", label: "Dashboard & settings", Icon: Settings },
                      { href: "/feed", label: "The Feed", Icon: Newspaper },
                      { href: "/trophies", label: "Trophies", Icon: Trophy },
                      // Clubs you're in, plus the club finder. Admins only until the club build is public.
                      ...(CLUB_DIRECTORY_PUBLIC || me?.is_admin
                        ? [{ href: CLUBS_NEAR_ME_PATH, label: "My clubs", Icon: Users }]
                        : []),
                      ...(MY_LISTINGS_ENABLED
                        ? [
                            { href: "/my/listings", label: "My listings", Icon: ClipboardList },
                            { href: "/my/alerts", label: "My alerts", Icon: BellRing },
                            { href: "/my/saved", label: "Saved ads", Icon: Heart },
                          ]
                        : []),
                      { href: "/help", label: "Help Center", Icon: LifeBuoy },
                    ].map(({ href, label, Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setDropdown(null)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ocean-200 hover:bg-white/5 hover:text-white"
                      >
                        <Icon className="w-4 h-4 text-ocean-400" />
                        {label}
                      </Link>
                    ))}
                    <div className="my-1 h-px bg-ocean-800/70" />
                    <button
                      type="button"
                      onClick={() => {
                        setDropdown(null);
                        handleSignOut();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ocean-300 hover:bg-white/5 hover:text-white"
                    >
                      <LogOut className="w-4 h-4 text-ocean-400" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link
              href="/login"
              className="px-4 py-2 text-sm text-ocean-300 hover:text-white transition-colors"
            >
              Sign In
            </Link>
          )}
          <Link
            href={POST_AD_PATH}
            className="px-5 py-2.5 text-sm font-medium bg-ocean-600 hover:bg-ocean-500 text-white rounded-xl transition-all duration-300 hover:shadow-lg hover:shadow-ocean-600/30 tracking-wide"
          >
            Post Free Ad
          </Link>
        </div>

        {/* Mobile: notifications + toggle */}
        <div className="md:hidden flex items-center gap-0.5">
          {/* Posting and Messages live on the bottom bar on phones. */}
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              openSiteSearch();
            }}
            aria-label="Search the site"
            className="p-2 text-ocean-300 hover:text-white"
          >
            <Search className="w-5 h-5" />
          </button>
          <NotificationBell variant="link" onNavigate={() => setOpen(false)} />
          <button
            className="p-2 text-ocean-300 hover:text-white"
            onClick={toggleMenu}
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu: just the site's sections. Your own stuff lives on the Me tab. */}
      {open && (
        <div className="md:hidden bg-ocean-950 border-t border-ocean-800/50 px-4 pt-3 pb-[calc(3rem_+_env(safe-area-inset-bottom))] h-[calc(100dvh_-_4rem_-_env(safe-area-inset-top))] overflow-y-auto overscroll-contain">
          <div className="space-y-4">
            {EXPLORE_GROUPS.map((g0) => {
              // The Society joins Community; a shop owner's own shop joins Buy & sell.
              const extra: { href: string; label: string; sub: string; Icon: typeof Fish; tint?: string; badge?: number }[] =
                g0.title === "Community"
                  ? [
                      { href: SOCIETY_PATH, label: "The Society", sub: "Members club, badges and awards", Icon: Crown, tint: "text-amber-300" },
                      ...(CLUB_DIRECTORY_PUBLIC || me?.is_admin
                        ? [{ href: CLUBS_NEAR_ME_PATH, label: "Clubs near me", sub: "Your clubs and local fish clubs", Icon: Users }]
                        : []),
                    ]
                  : g0.title === "Buy & sell" && user && hasShop
                    ? [{
                        href: myShops.href,
                        label: myShops.label,
                        sub: myShops.unanswered > 0
                          ? `${myShops.unanswered} review${myShops.unanswered === 1 ? "" : "s"} waiting on a reply`
                          : myShops.shops.length === 1 ? myShops.shops[0].name : "Updates, photos, hours and reviews",
                        Icon: Store,
                        badge: myShops.unanswered,
                      }]
                    : [];
              const g = { ...g0, links: [...g0.links, ...extra] as typeof extra };
              return (
              <div key={g.title}>
                <p className="px-2 pb-1.5 font-mono text-[11px] uppercase tracking-widest text-ocean-500">{g.title}</p>
                <div className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
                  {g.links.map(({ href, label, sub, Icon, tint, badge }) => (
                    <Link
                      key={href}
                      href={href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "flex items-center gap-3 border-b border-white/5 px-3 py-2.5 last:border-0 active:bg-white/10",
                        onSection(href) ? "bg-ocean-700/40" : ""
                      )}
                    >
                      <Icon className={cn("h-5 w-5 shrink-0", tint ?? g.tint)} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block text-[15px] font-medium text-white">{label}</span>
                        <span className="block truncate text-xs text-ocean-400">{sub}</span>
                      </span>
                      {!!badge && badge > 0 && (
                        <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold text-ocean-950">
                          {badge > 9 ? "9+" : badge}
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 shrink-0 text-ocean-600" />
                    </Link>
                  ))}
                </div>
              </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center justify-center gap-6 text-sm text-ocean-400">
            <Link href="/about" onClick={() => setOpen(false)} className="inline-flex items-center gap-1.5 py-2 hover:text-white">
              <Info className="h-4 w-4" /> About
            </Link>
            <Link href="/help" onClick={() => setOpen(false)} className="inline-flex items-center gap-1.5 py-2 hover:text-white">
              <LifeBuoy className="h-4 w-4" /> Help Center
            </Link>
          </div>
          {!user && (
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="mt-4 block rounded-xl bg-ocean-600 py-3 text-center font-medium text-white"
            >
              Sign in
            </Link>
          )}
        </div>
      )}
      <SearchModal />
    </header>
  );
}
