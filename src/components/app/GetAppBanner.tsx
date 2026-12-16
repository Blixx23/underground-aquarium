"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { APP_STORE_URL } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";

const KEY = "ua:appBannerClosed";
const COUNT_KEY = "ua:appBannerCloses";
const PAGES_KEY = "ua:appBannerPages";
const QUIET_DAYS = 60;
const MAX_CLOSES = 2;
const MIN_PAGES = 2;
// Long enough for a "join free" card to appear first, so we can step aside.
const WAIT_MS = 1500;

/** True while the visitor has closed it recently, or often enough to mean no. */
function isQuiet() {
  try {
    const closed = Number(localStorage.getItem(KEY) ?? 0);
    if (!closed) return false;
    // Anyone who closed it before closes were counted has closed it once.
    const closes = Number(localStorage.getItem(COUNT_KEY) ?? 1);
    return closes >= MAX_CLOSES || Date.now() - closed < QUIET_DAYS * 86_400_000;
  } catch {
    return false; // storage blocked: nothing remembered
  }
}

/**
 * A bright "Get the app" bar for iPhone and iPad visitors on the website.
 * Safari's own app banner takes the page's dark colours and disappears
 * into it, so this replaces it. Kept gentle on purpose: never inside the
 * app, never for signed-in members, never on the first page of a visit,
 * never alongside a "join free" card. Closing it buys 60 days of quiet,
 * and closing it twice turns it off for good.
 */
export default function GetAppBanner() {
  const pathname = usePathname();
  const pages = useRef(0);
  const lastPath = useRef<string | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(false);
    if (!APP_STORE_URL) return;
    const ua = navigator.userAgent;
    const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (!iOS || /UAApp/.test(ua)) return;

    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      pages.current += 1;
      try {
        // Survives full page loads within the same visit.
        pages.current = Number(sessionStorage.getItem(PAGES_KEY) ?? 0) + 1;
        sessionStorage.setItem(PAGES_KEY, String(pages.current));
      } catch {
        /* storage blocked: the count above still works */
      }
    }
    if (pages.current < MIN_PAGES || isQuiet()) return;

    let active = true;
    const timer = setTimeout(async () => {
      const { data } = await createClient().auth.getSession();
      if (!active || data.session) return;
      if (document.querySelector("[data-join-prompt]")) return;
      setShow(true);
    }, WAIT_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pathname]);

  if (!show) return null;

  function close() {
    setShow(false);
    try {
      const before = Number(localStorage.getItem(COUNT_KEY) ?? (localStorage.getItem(KEY) ? 1 : 0));
      localStorage.setItem(COUNT_KEY, String(before + 1));
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* fine */
    }
  }

  return (
    <div
      role="region"
      aria-label="Get the Underground Aquarium app"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-[60] flex items-center gap-3 rounded-2xl border border-white/70 bg-gradient-to-r from-emerald-300 via-teal-200 to-sky-300 p-3 shadow-[0_12px_40px_rgba(0,0,0,0.45)]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl shadow" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold leading-tight text-ocean-950">Underground Aquarium</p>
        <p className="truncate text-xs font-medium text-ocean-900">Free on the App Store</p>
      </div>
      <a
        href={APP_STORE_URL}
        onClick={close}
        className="shrink-0 rounded-full bg-ocean-950 px-4 py-2 text-sm font-bold text-white shadow hover:bg-ocean-900"
      >
        Get the app
      </a>
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="shrink-0 rounded-full p-1.5 text-ocean-900 hover:bg-white/40"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
