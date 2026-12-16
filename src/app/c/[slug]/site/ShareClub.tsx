"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

/** Share the club page: the phone's share sheet, or copy the link. */
export default function ShareClub({ name, path }: { name: string; path: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* closed the share sheet */
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-ocean-700/60 px-3 text-sm text-ocean-200 hover:bg-ocean-800/60 hover:text-white"
    >
      {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Share2 className="h-4 w-4" />}
      {copied ? "Link copied" : "Share"}
    </button>
  );
}
