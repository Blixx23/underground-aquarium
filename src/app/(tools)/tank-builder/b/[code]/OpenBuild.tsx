"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Sends people on to the builder with the shared build loaded (link previews stay on this page). */
export default function OpenBuild({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(href);
  }, [router, href]);
  return null;
}
