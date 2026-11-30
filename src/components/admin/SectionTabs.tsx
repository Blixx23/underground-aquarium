"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_SECTIONS } from "@/lib/admin/sections";

/**
 * Tabs across the top of a menu item that covers more than one page (Shops:
 * All, New, Claims, Fixes, Wholesale). The admin layout draws them for every
 * page, from the section's `also` list in lib/admin/sections.ts, so a page
 * never has to add them itself. A detail page under a tab (/admin/shops/123)
 * keeps that tab lit.
 */
export default function SectionTabs({ pending = {} }: { pending?: Record<string, number> }) {
  const pathname = usePathname() || "";
  const hit = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/"));

  const section = ADMIN_SECTIONS.find((s) => s.also?.length && (hit(s.href) || s.also.some((a) => hit(a.href))));
  if (!section?.also?.length) return null;

  const tabs = [{ href: section.href, label: section.tab ?? section.label }, ...section.also];
  // The longest matching tab wins, so /admin/stores doesn't light up for /admin/store-fixes.
  const current = tabs.filter((t) => hit(t.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  // Waiting counts per tab, from the section's queues.
  const waitingFor = (href: string) =>
    (section.queues ?? []).filter((q) => (q.href ?? section.href) === href).reduce((n, q) => n + (pending[q.label] ?? 0), 0);

  return (
    <div className="mb-6 flex gap-1 overflow-x-auto border-b border-ocean-800/70 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist">
      {tabs.map((t) => {
        const on = t.href === current;
        const n = waitingFor(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            role="tab"
            aria-selected={on}
            className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2 text-sm transition-colors ${
              on ? "border-amber-400 text-white" : "border-transparent text-ocean-400 hover:text-white"
            }`}
          >
            {t.label}
            {n > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-semibold text-ocean-950">{n}</span>}
          </Link>
        );
      })}
    </div>
  );
}
