"use client";

import { useEffect, useMemo, useState } from "react";
import { Fish } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import NoPhoto from "@/components/marketplace/NoPhoto";
import ZoomPhoto from "@/components/photos/ZoomPhoto";
import { thumb } from "@/lib/images/thumb";

export default function ListingGallery({
  listingId,
  images,
  title,
  category,
  countView,
}: {
  listingId: string;
  images: string[];
  title: string;
  /** Picks the look of the no-photo panel. */
  category: string;
  /** False when the viewer owns the listing — don't inflate their own count. */
  countView: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!countView) return;

    // One view per listing per browser session. Without this, every
    // back-navigation would bump the counter again.
    const key = `ua:viewed:${listingId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage blocked — counting once per page load is still fine.
    }

    supabase.rpc("increment_listing_views", { p_listing_id: listingId })
      // A Supabase call only runs once something asks for its result, so ask.
      .then(() => {}, () => {});
  }, [supabase, listingId, countView]);

  if (images.length === 0) {
    return (
      // No photo: a short panel on phones so the ad itself stays on screen; the full card on wide screens.
      <div className="h-40 overflow-hidden rounded-2xl border border-ocean-800/60 lg:aspect-[4/3] lg:h-auto">
        <NoPhoto category={category} />
      </div>
    );
  }

  return (
    <div>
      <ZoomPhoto
        key={index}
        images={images}
        start={index}
        label="View photos full screen"
        className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-ocean-950 border border-ocean-800/60"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {/* A screen-sized copy, loaded first: the 2000 px original made this the slowest page on phones.
            Tapping still opens the full-size photo. */}
        <img
          src={thumb(images[index], 828)}
          srcSet={[640, 828, 1080, 1200].map((w) => `${thumb(images[index], w as 640 | 828 | 1080 | 1200)} ${w}w`).join(", ")}
          sizes="(min-width: 1024px) 560px, 100vw"
          fetchPriority={index === 0 ? "high" : "auto"}
          decoding="async"
          alt={`${title}, photo ${index + 1} of ${images.length}`}
          className="w-full h-full object-contain"
        />
      </ZoomPhoto>

      {images.length > 1 && (
        <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => setIndex(i)}
              className={`shrink-0 w-20 h-20 rounded-xl overflow-hidden border transition-colors ${
                i === index
                  ? "border-ocean-400"
                  : "border-ocean-800/60 hover:border-ocean-600"
              }`}
              aria-label={`Show photo ${i + 1}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumb(src, 256)}
                alt=""
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
