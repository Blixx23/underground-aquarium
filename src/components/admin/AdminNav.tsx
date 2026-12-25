"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ExternalLink, Fish } from "lucide-react";
import { ADMIN_SECTIONS, placeFor } from "@/lib/admin/sections";
import { useKeepInView } from "./useKeepInView";

/**
 * The admin's own frame: a menu down the left on a computer, a top bar with a
 * swipeable strip on a phone. The public header isn't shown here, so this also
 * holds the way back to the site. The items come from ADMIN_SECTIONS.
 */
export default function AdminNav({ pending = {} }: { pending?: Record<string, number> }) {
  const current = placeFor(usePathname() || "")?.section.href;
  const strip = useKeepInView<HTMLElement>(current);
  const count = (href: string) => {
    const n = pending[href] ?? 0;
    return n > 0 ? <span className="rounded-full bg-amber-200 px-1.5 text-xs font-semibold tabular-nums text-amber-900">{n}</span> : null;
  };
  const brand = (
    <Link href="/admin" className="flex items-center gap-2.5 font-semibold text-slate-900">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#041525] text-[#7dc4f0]"><Fish className="h-[18px] w-[18px]" /></span>
      <span className="leading-tight">Underground Aquarium</span>
    </Link>
  );

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          {brand}
          <span className="flex items-center">
            <Link href="/notifications" aria-label="Notifications" className="grid h-11 w-11 place-items-center text-slate-600"><Bell className="h-5 w-5" /></Link>
            <Link href="/feed" aria-label="Back to the site" className="grid h-11 w-11 place-items-center text-slate-600"><ExternalLink className="h-5 w-5" /></Link>
          </span>
        </div>
        <nav ref={strip} aria-label="Admin" className="relative flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ADMIN_SECTIONS.map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={current === href ? "page" : undefined}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium ${
                current === href ? "bg-sky-100 text-sky-900" : "text-slate-600"
              }`}
            >
              <Icon className="h-4 w-4" /> {label} {count(href)}
            </Link>
          ))}
        </nav>
      </header>

      <aside className="hidden border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 flex h-screen flex-col overflow-y-auto p-4">
          <div className="mb-6 px-2 pt-1">{brand}</div>
          <nav aria-label="Admin">
            <ul className="space-y-1">
              {ADMIN_SECTIONS.map(({ href, label, sub, Icon }) => {
                const on = current === href;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={on ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 ${on ? "bg-sky-100 text-sky-900" : "text-slate-700 hover:bg-slate-100"}`}
                    >
                      <Icon className={`h-5 w-5 shrink-0 ${on ? "text-sky-800" : "text-slate-500"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium leading-snug">{label}</span>
                        <span className={`block truncate text-xs ${on ? "text-sky-800" : "text-slate-600"}`}>{sub}</span>
                      </span>
                      {count(href)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="mt-auto space-y-1 border-t border-slate-200 pt-3 text-sm">
            <Link href="/notifications" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100"><Bell className="h-4 w-4 text-slate-500" /> Notifications</Link>
            <Link href="/feed" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100"><ExternalLink className="h-4 w-4 text-slate-500" /> Back to the site</Link>
          </div>
        </div>
      </aside>
    </>
  );
}
