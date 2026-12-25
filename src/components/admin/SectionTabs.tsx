"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { placeFor, tabsOf } from "@/lib/admin/sections";
import { useKeepInView } from "./useKeepInView";

/**
 * Tabs across the top of a menu item that covers more than one page. The admin
 * layout draws them for every page, from the section's `also` list in
 * lib/admin/sections.ts, so a page never has to add them itself. A detail page
 * under a tab (/admin/crm/shops/123) keeps that tab lit.
 */
export default function SectionTabs({ pending = {} }: { pending?: Record<string, number> }) {
  const place = placeFor(usePathname() || "");
  const strip = useKeepInView<HTMLElement>(place?.tab);
  if (!place?.section.also?.length) return null;
  const { section, tab: current } = place;
  // Waiting counts per tab, from the section's queues.
  const waitingFor = (href: string) =>
    (section.queues ?? []).filter((q) => (q.href ?? section.href).split("?")[0] === href).reduce((n, q) => n + (pending[q.label] ?? 0), 0);

  return (
    <nav ref={strip} aria-label={section.label} className="relative mb-6 flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabsOf(section).map((t) => {
        const on = t.href === current;
        const n = waitingFor(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`-mb-px inline-flex min-h-[44px] shrink-0 items-center gap-1.5 border-b-2 px-3 text-[15px] font-medium ${
              on ? "border-sky-700 text-sky-800" : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
            {n > 0 && <span className="rounded-full bg-amber-200 px-1.5 text-xs font-semibold text-amber-900">{n}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
