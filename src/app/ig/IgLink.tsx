"use client";

import Link from "next/link";
import { track } from "@vercel/analytics";
import type { ReactNode } from "react";

/** A link-in-bio button that records which button Instagram visitors tap. */
export default function IgLink({
  href,
  name,
  external,
  className,
  children,
}: {
  href: string;
  name: string;
  external?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const onClick = () => track("IG link clicked", { link: name });
  if (external)
    return (
      <a href={href} target="_blank" rel="noopener" onClick={onClick} className={className}>
        {children}
      </a>
    );
  return (
    <Link href={href} onClick={onClick} className={className}>
      {children}
    </Link>
  );
}
