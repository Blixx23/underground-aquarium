"use client";

import { useEffect } from "react";

/**
 * Keeps phones on the newest site. The iPhone app (and any tab left open)
 * holds the site's code in memory, so after a deploy people keep seeing the
 * old version until they force-close it. This checks /api/version whenever
 * the app comes back to the screen (and every 10 minutes while open). If a
 * newer deploy is live, it reloads: right away if the person just returned
 * to the app, otherwise on their next tap of a link, so nobody loses what
 * they're typing.
 */
export default function UpdateWatcher({ build }: { build: string }) {
  useEffect(() => {
    if (!build || build === "dev") return;
    let stale = false;
    let checking = false;

    async function check(): Promise<boolean> {
      if (checking) return stale;
      checking = true;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (res.ok) {
          const v = (await res.json()) as { sha?: string };
          if (v.sha && v.sha !== "dev" && v.sha !== build) stale = true;
        }
      } catch {
        /* offline: try again later */
      } finally {
        checking = false;
      }
      return stale;
    }

    function typing(): boolean {
      const el = document.activeElement as HTMLElement | null;
      return !!el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);
    }

    async function onVisible() {
      if (document.visibilityState !== "visible") return;
      if ((await check()) && !typing()) window.location.reload();
    }

    // On the next link tap after an update, do a full load instead of an in-app hop.
    function onClick(e: MouseEvent) {
      if (!stale) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.origin !== location.origin || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      window.location.assign(a.href);
    }

    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("click", onClick, true);
    const t = window.setInterval(check, 10 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("click", onClick, true);
      window.clearInterval(t);
    };
  }, [build]);

  return null;
}
