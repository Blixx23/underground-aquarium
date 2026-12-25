"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/** The admin has its own frame, so the public header, footer and app banner stay off those pages. */
export default function NotInAdmin({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  return pathname === "/admin" || pathname.startsWith("/admin/") ? null : <>{children}</>;
}
