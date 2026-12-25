"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * The admin has its own frame, so the public header, footer, phone bar and app banner stay off those pages.
 * The Society's admin page lives at a club address and only shows that frame to site admins, so
 * there the wrapper is hidden by CSS instead, when the frame is on the page (globals.css).
 */
export default function NotInAdmin({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return null;
  return <div data-site-frame className="contents">{children}</div>;
}
