"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink, Link2, X } from "lucide-react";
import { hostOf, type LinkPreview } from "@/lib/links/types";

/** The preview card for a link on a post: picture, title, description, site. */
export default function LinkCard({
  link,
  onRemove,
  loading = false,
}: {
  link: LinkPreview;
  onRemove?: () => void;
  loading?: boolean;
}) {
  const site = link.site || hostOf(link.url);
  // Our own pages open in place (and stay in the app); other sites open a new tab.
  const own = /(^|\.)undergroundaquarium\.com$/i.test(hostOf(link.url));
  const ownPath = own ? new URL(link.url).pathname + new URL(link.url).search : null;
  const label = own ? `Open ${(link.title || "page").split(/[:|]/)[0].trim()}` : `Visit ${site}`;
  // Compact, one row: small picture on the left, words on the right.
  const inner = (
    <div className="flex items-stretch">
      {link.image ? (
        <div className="relative w-28 shrink-0 self-stretch overflow-hidden bg-ocean-900 sm:w-36">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={link.image}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-left"
            onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = "none")}
          />
        </div>
      ) : (
        <span className="ml-3 mt-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ocean-800 text-ocean-300">
          <Link2 className="h-4 w-4" />
        </span>
      )}
      <div className="min-w-0 flex-1 px-3 py-2.5">
        <p className="truncate text-[11px] uppercase tracking-wide text-ocean-400">{loading ? "Loading preview…" : site}</p>
        <p className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-white">{link.title || hostOf(link.url)}</p>
        {link.description && <p className="mt-0.5 line-clamp-1 text-xs text-ocean-300">{link.description}</p>}
        {!onRemove && (
          <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-300 group-hover:text-sky-200">
            {label}
            {own ? <ArrowRight className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative mt-3 overflow-hidden rounded-xl border border-ocean-700/60 bg-ocean-950/60 transition-colors hover:border-ocean-500/70">
      {onRemove ? (
        <>
          <div className={loading ? "animate-pulse" : ""}>{inner}</div>
          <button
            type="button"
            onClick={onRemove}
            aria-label="Remove link"
            className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white hover:bg-black"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </>
      ) : (
        ownPath ? (
          <Link href={ownPath} className="group block">
            {inner}
          </Link>
        ) : (
          <a href={link.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="group block">
            {inner}
          </a>
        )
      )}
    </div>
  );
}
