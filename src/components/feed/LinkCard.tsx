"use client";

import { Link2, X } from "lucide-react";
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
  const inner = (
    <>
      {link.image ? (
        <div className="relative aspect-[1.91/1] w-full overflow-hidden bg-ocean-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={link.image}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
            onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = "none")}
          />
        </div>
      ) : null}
      <div className="flex items-start gap-3 px-3.5 py-3">
        {!link.image && (
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ocean-800 text-ocean-300">
            <Link2 className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] uppercase tracking-wide text-ocean-400">{loading ? "Loading preview…" : site}</p>
          <p className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-snug text-white">
            {link.title || hostOf(link.url)}
          </p>
          {link.description && <p className="mt-0.5 line-clamp-2 text-sm text-ocean-300">{link.description}</p>}
        </div>
      </div>
    </>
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
        <a href={link.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="block">
          {inner}
        </a>
      )}
    </div>
  );
}
