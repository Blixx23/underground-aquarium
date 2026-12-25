"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { placeFor, rowUnder, tabsOf } from "@/lib/admin/sections";
import { useKeepInView } from "./useKeepInView";

/**
 * Tabs across the top of a menu item that covers more than one page. The admin
 * layout draws them for every page, from the section's `also` list in
 * lib/admin/sections.ts, so a page never has to add them itself. A detail page
 * under a tab (/admin/crm/shops/123) keeps that tab lit.
 */
export default function SectionTabs({ pending = {} }: { pending?: Record<string, number> }) {
  const path = usePathname() || "";
  const place = placeFor(path);
  const strip = useKeepInView<HTMLElement>(place?.tab);
  if (!place?.section.also?.length) return null;
  const { section, page, tab: current } = place;
  // The contact lists link to their own extra pages, so they stay clean.
  const row = path.startsWith("/admin/crm") ? [] : rowUnder(section, current);
  // Waiting counts from the section's queues. A tab's count includes the pages under it.
  const waitingFor = (match: (href: string) => boolean) =>
    (section.queues ?? []).filter((q) => match((q.href ?? section.href).split("?")[0])).reduce((n, q) => n + (pending[q.label] ?? 0), 0);
  const badge = (n: number) => n > 0 && <span className="rounded-full bg-amber-200 px-1.5 text-xs font-semibold text-amber-900">{n}</span>;

  return (
    <div className="mb-6">
    <nav ref={strip} aria-label={section.label} className="relative flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabsOf(section).map((t) => {
        const on = t.href === current;
        const n = waitingFor((h) => (placeFor(h)?.tab ?? h) === t.href);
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
            {badge(n)}
          </Link>
        );
      })}
    </nav>
    {row.length > 0 && (
      <nav aria-label={`More in ${tabsOf(section).find((t) => t.href === current)?.label}`} className="flex flex-wrap gap-x-5 gap-y-1 pt-3 text-sm">
        {row.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.href === page ? "page" : undefined}
            className={`inline-flex min-h-[32px] items-center gap-1.5 ${t.href === page ? "font-semibold text-slate-900" : "text-sky-800 hover:underline"}`}
          >
            {t.row ?? t.label}
            {t.href !== current && badge(waitingFor((h) => h === t.href))}
          </Link>
        ))}
      </nav>
    )}
    </div>
  );
}
