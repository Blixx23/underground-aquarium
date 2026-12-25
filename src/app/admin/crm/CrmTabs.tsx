"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Store, Users } from "lucide-react";

export default function CrmTabs() {
  const clubs = (usePathname() || "").startsWith("/admin/crm/clubs");
  const tab = (on: boolean) =>
    `inline-flex items-center gap-2 border-b-2 px-4 py-3 text-[15px] font-medium ${
      on ? "border-sky-700 text-sky-800" : "border-transparent text-slate-600 hover:text-slate-900"
    }`;
  return (
    <div className="flex items-center gap-1 border-b border-slate-200 bg-white px-2 sm:px-4">
      <Link href="/admin/crm" aria-current={!clubs ? "page" : undefined} className={tab(!clubs)}>
        <Store className="h-4 w-4" /> Shops
      </Link>
      <Link href="/admin/crm/clubs" aria-current={clubs ? "page" : undefined} className={tab(clubs)}>
        <Users className="h-4 w-4" /> Clubs
      </Link>
    </div>
  );
}
