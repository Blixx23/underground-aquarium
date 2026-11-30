"use client";

import { useIsTeen } from "@/lib/age/useTeen";
import TeenNotice from "@/components/TeenNotice";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Fish,
  Loader2,
  ImagePlus,
  X,
  MapPin,
  MessageCircle,
} from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIES } from "@/lib/marketplace/categories";
import { CONDITIONS } from "@/lib/marketplace/listings";
import type { MarketRegion } from "@/lib/marketplace/regions";
import { LISTING_LIFETIME_DAYS, LISTINGS_EXPIRE } from "@/lib/config";
import { prepareImage } from "@/lib/images/prepareImage";
import { tidyCity } from "@/lib/marketplace/place";

const MAX_PHOTOS = 8;

// Anything alive is regulated differently state to state, so these categories
// get a reminder that checking the rules is the poster's job.
const LIVE_CATEGORIES = new Set([
  "livestock-freshwater",
  "livestock-saltwater",
  "livestock-inverts",
  "plants",
]);


type ListingKind = "sale" | "free" | "wanted";

type Photo = { file: File; preview: string };

/** The shape the edit page hands in. Absent means "posting something new". */
export type ExistingListing = {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string | null;
  price_cents: number | null;
  is_wanted: boolean;
  condition: string | null;
  city: string | null;
  images: string[] | null;
  region_id: string;
  state_code: string;
  allow_messages: boolean;
  show_email: boolean;
  contact_phone: string | null;
};

function slugify(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Supabase errors are plain objects, not Error instances, so `err.message`
 * was being swallowed and everyone saw "something went wrong". This digs the
 * real reason out of whatever gets thrown.
 */
function describeError(err: unknown, fallback: string): string {
  if (typeof err === "string" && err.trim()) return err;

  if (err && typeof err === "object") {
    const e = err as {
      message?: string;
      error?: string;
      details?: string;
      hint?: string;
      code?: string;
      statusCode?: string | number;
    };
    const parts = [e.message || e.error, e.details, e.hint].filter(
      (p): p is string => typeof p === "string" && p.trim().length > 0
    );
    const code = e.code ?? e.statusCode;
    if (parts.length > 0) {
      return code ? `${parts.join(" — ")} (${code})` : parts.join(" — ");
    }
    if (code) return `${fallback} (${code})`;
  }

  return fallback;
}

function kindOf(listing: ExistingListing): ListingKind {
  if (listing.is_wanted) return "wanted";
  if (listing.price_cents === 0) return "free";
  return "sale";
}

function PostListingFormInner({
  regions,
  existing,
}: {
  regions: MarketRegion[];
  existing?: ExistingListing;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const isEdit = !!existing;

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  const [kind, setKind] = useState<ListingKind>(
    existing ? kindOf(existing) : "sale"
  );
  const [title, setTitle] = useState(existing?.title ?? "");
  const [category, setCategory] = useState(existing?.category ?? "");
  // Live animals and plants: condition doesn't apply.
  const isLive = category.startsWith("livestock-") || category === "plants";
  const [stateCode, setStateCode] = useState(existing?.state_code ?? "");
  const [regionId, setRegionId] = useState(existing?.region_id ?? "");
  const [city, setCity] = useState(existing?.city ?? "");
  const [price, setPrice] = useState(
    existing && existing.price_cents !== null && existing.price_cents > 0
      ? (existing.price_cents / 100).toFixed(2)
      : ""
  );
  const [condition, setCondition] = useState(existing?.condition ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [photos, setPhotos] = useState<Photo[]>([]);
  // Photos already living in storage. Removing one here just drops the URL
  // from the listing; the file itself stays in the bucket.
  const [keptImages, setKeptImages] = useState<string[]>(
    existing?.images ?? []
  );
  const [converting, setConverting] = useState(false);

  const [showEmail, setShowEmail] = useState(existing?.show_email ?? false);
  const [contactPhone, setContactPhone] = useState(
    existing?.contact_phone ?? ""
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A price that looks like a slip gets one "are you sure?"; the seller's second tap posts it.
  const [priceChecked, setPriceChecked] = useState<string | null>(null);

  const photoCount = keptImages.length + photos.length;

  // States, in alphabetical order by name.
  const states = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of regions) seen.set(r.state_code, r.state_name);
    return [...seen.entries()]
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [regions]);

  const selectedStateName = useMemo(
    () => states.find((s) => s.code === stateCode)?.name ?? "",
    [states, stateCode]
  );

  const selectedRegionName = useMemo(() => {
    const region = regions.find((r) => r.id === regionId);
    if (!region) return "";
    return `${region.name}, ${region.state_name}`;
  }, [regions, regionId]);

  const stateRegions = useMemo(
    () => regions.filter((r) => r.state_code === stateCode),
    [regions, stateCode]
  );

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      setUser(data.user);
      setCheckingAuth(false);
    })();
  }, [supabase]);

  // Remember the last area someone posted in — most people post repeatedly
  // from the same place, and retyping it every time is friction we don't need.
  // Never applied when editing: that listing already has an area.
  useEffect(() => {
    if (isEdit) return;
    try {
      const saved = localStorage.getItem("ua:lastRegion");
      if (!saved) return;
      const parsed = JSON.parse(saved) as { stateCode: string; regionId: string };
      if (parsed.stateCode && regions.some((r) => r.id === parsed.regionId)) {
        setStateCode(parsed.stateCode);
        setRegionId(parsed.regionId);
      }
    } catch {
      // No saved area, or storage is blocked. Not a problem.
    }
  }, [regions, isEdit]);

  // Changing state clears a region that no longer belongs to it.
  useEffect(() => {
    if (!regionId) return;
    const stillValid = regions.some(
      (r) => r.id === regionId && r.state_code === stateCode
    );
    if (!stillValid) setRegionId("");
  }, [stateCode, regionId, regions]);

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const selected = Array.from(input.files ?? []);
    if (selected.length === 0) return;
    setError(null);

    const room = MAX_PHOTOS - photoCount;
    if (room <= 0) {
      setError(`That's the limit — ${MAX_PHOTOS} photos per listing.`);
      // Clear the picker so choosing the same file again still fires onChange.
      input.value = "";
      return;
    }

    setConverting(true);
    const added: Photo[] = [];
    const failures: string[] = [];

    for (const original of selected.slice(0, room)) {
      try {
        // Handles HEIC conversion, EXIF rotation and downscaling.
        const file = await prepareImage(original);
        added.push({ file, preview: URL.createObjectURL(file) });
      } catch (err) {
        failures.push(
          err instanceof Error
            ? err.message
            : `"${original.name}" couldn't be processed.`
        );
      }
    }

    if (added.length > 0) {
      setPhotos((prev) => [...prev, ...added]);
    }
    if (failures.length > 0) {
      setError(failures.join(" "));
    }

    setConverting(false);
    input.value = "";
  }

  function removePhoto(index: number) {
    setPhotos((prev) => {
      const next = [...prev];
      const [gone] = next.splice(index, 1);
      if (gone) URL.revokeObjectURL(gone.preview);
      return next;
    });
  }

  async function submit() {
    setError(null);

    if (!title.trim()) {
      setError("Give your listing a title.");
      return;
    }
    if (!category) {
      setError("Pick a category.");
      return;
    }
    if (!regionId) {
      setError("Choose the area you're posting in.");
      return;
    }

    let priceCents: number | null = null;
    if (kind === "free") {
      priceCents = 0;
    } else if (kind === "sale") {
      const trimmed = price.trim();
      if (trimmed === "") {
        // Left blank on purpose = "make an offer".
        priceCents = null;
      } else {
        const parsed = parseFloat(trimmed);
        if (isNaN(parsed) || parsed < 0) {
          setError("Enter a valid price, or leave it blank for 'make an offer'.");
          return;
        }
        priceCents = Math.round(parsed * 100);
      }
    }

    // Catch the two common slips once: a $1 placeholder price, and a title
    // that names a different price than the price box.
    if (kind === "sale" && priceCents !== null && priceCents > 0) {
      const key = `${priceCents}|${title}`;
      const inTitle = [...title.matchAll(/\$\s?(\d+(?:\.\d{1,2})?)/g)].map((m) => Math.round(parseFloat(m[1]) * 100));
      const titleMismatch = inTitle.length > 0 && !inTitle.includes(priceCents);
      if (priceChecked !== key && (priceCents <= 100 || titleMismatch)) {
        setPriceChecked(key);
        setError(
          titleMismatch
            ? `Your title says $${(inTitle[0] / 100).toFixed(inTitle[0] % 100 ? 2 : 0)} but the price box says $${(priceCents / 100).toFixed(priceCents % 100 ? 2 : 0)}. Fix one, or tap post again to keep it as is.`
            : `Is $${(priceCents / 100).toFixed(2)} the real price? Leave the price empty to show "Make an offer" instead, or tap post again to keep it.`
        );
        return;
      }
    }

    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const currentUser = userData.user;
      if (!currentUser) {
        setError("You need to be signed in to post.");
        setBusy(false);
        return;
      }

      // Upload photos first — a listing with half its photos missing is
      // worse than a listing that failed to post at all.
      const imageUrls: string[] = [];
      for (const photo of photos) {
        const ext = photo.file.name.split(".").pop()?.toLowerCase() || "jpg";
        const path = `${currentUser.id}/${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("listing-images")
          .upload(path, photo.file, {
            contentType: photo.file.type || "image/jpeg",
            upsert: false,
          });
        if (uploadError) {
          throw new Error(
            `Photo upload failed: ${describeError(uploadError, "unknown storage error")}`
          );
        }
        const { data: publicUrl } = supabase.storage
          .from("listing-images")
          .getPublicUrl(path);
        imageUrls.push(publicUrl.publicUrl);
      }

      // Photos already on the listing keep their order, new ones go after.
      const allImages = [...keptImages, ...imageUrls];

      // Everything except identity, slug and status is written the same way
      // whether this is a new post or an edit.
      const fields = {
        region_id: regionId,
        // The trigger overwrites this from region_id, so it can't drift out
        // of sync. region_slug is only sent on insert, to satisfy its NOT NULL.
        state_code: stateCode,
        title: title.trim(),
        category,
        description: description.trim() || null,
        price_cents: priceCents,
        is_wanted: kind === "wanted",
        condition: kind === "wanted" || isLive ? null : condition || null,
        city: tidyCity(city) || null,
        images: allImages.length ? allImages : null,
        // Every poster has an account, so every listing can be messaged.
        allow_messages: true,
        show_email: showEmail,
      };

      // Email and phone go in a separate private table (listing_contacts)
      // that the public can't read. The email is only stored when they opt in.
      const contact = {
        contact_email: showEmail ? currentUser.email ?? null : null,
        contact_phone: contactPhone.trim() || null,
      };
      async function saveContact(listingId: string) {
        const { error: contactError } = await supabase
          .from("listing_contacts")
          .upsert({ listing_id: listingId, ...contact, updated_at: new Date().toISOString() }, { onConflict: "listing_id" });
        if (contactError) {
          throw new Error(`Saving your contact details failed: ${describeError(contactError, "unknown database error")}`);
        }
      }

      let finalSlug: string;

      if (existing) {
        const { error: updateError } = await supabase
          .from("listings")
          .update(fields)
          .eq("id", existing.id);
        if (updateError) {
          throw new Error(
            `Saving failed: ${describeError(updateError, "unknown database error")}`
          );
        }
        await saveContact(existing.id);
        finalSlug = existing.slug;
      } else {
        const listingSlug = `${slugify(title).slice(0, 60)}-${Math.random()
          .toString(36)
          .slice(2, 8)}`;

        const { data: created, error: insertError } = await supabase
          .from("listings")
          .insert({
            ...fields,
            region_slug: "",
            user_id: currentUser.id,
            slug: listingSlug,
            status: "active",
          })
          .select("id, slug")
          .single();
        if (insertError) {
          throw new Error(
            `Posting failed: ${describeError(insertError, "unknown database error")}`
          );
        }
        if (contact.contact_email || contact.contact_phone) await saveContact(created.id as string);
        finalSlug = created.slug as string;

        // Onboarding grant — server verifies ownership; idempotent.
        fetch("/api/bubbles/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source: "first_listing" }),
        }).catch(() => {});
      }

      try {
        localStorage.setItem(
          "ua:lastRegion",
          JSON.stringify({ stateCode, regionId })
        );
      } catch {
        // Storage blocked. Harmless.
      }

      // A new ad opens with the share box highlighted; an edit just shows the ad.
      router.push(existing ? `/listing/${finalSlug}` : `/listing/${finalSlug}?posted=1`);
      router.refresh();
    } catch (err) {
      setError(
        describeError(
          err,
          isEdit
            ? "Something went wrong saving your changes."
            : "Something went wrong posting your listing."
        )
      );
      setBusy(false);
    }
  }

  if (checkingAuth) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 text-ocean-500 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto text-center py-20">
        <Fish className="w-10 h-10 text-ocean-600 mx-auto mb-4" />
        <h2 className="font-display text-2xl text-white mb-2">
          Sign in to post
        </h2>
        <p className="text-ocean-400 mb-6">
          Posting is free. An account just keeps the site free of spam and lets
          buyers message you.
        </p>
        <div className="flex items-center justify-center gap-3">
          <Link
            href="/login"
            className="px-6 py-3 rounded-xl bg-ocean-700 text-white hover:bg-ocean-600 transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="px-6 py-3 rounded-xl border border-ocean-700/60 text-ocean-200 hover:text-white hover:border-ocean-600 transition-colors"
          >
            Create account
          </Link>
        </div>
      </div>
    );
  }

  const inputClass =
    "w-full rounded-xl bg-ocean-900/60 border border-ocean-800/60 px-4 py-3 text-white placeholder-ocean-600 focus:outline-none focus:border-ocean-500 transition-colors";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-7"
    >
      {error && (
        <div className="rounded-xl border border-coral-500/40 bg-coral-500/10 px-5 py-4 text-coral-300">
          {error}
        </div>
      )}

      {/* What kind of post */}
      <div>
        <label className="block text-sm text-ocean-300 mb-2">
          What are you posting?
        </label>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { key: "sale", label: "For sale" },
              { key: "free", label: "Free" },
              { key: "wanted", label: "Wanted" },
            ] as { key: ListingKind; label: string }[]
          ).map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setKind(option.key)}
              className={`rounded-xl px-4 py-3 text-sm font-medium border transition-colors ${
                kind === option.key
                  ? "bg-ocean-600 border-ocean-500 text-white"
                  : "bg-ocean-900/50 border-ocean-800/60 text-ocean-300 hover:text-white hover:border-ocean-600/70"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm text-ocean-300 mb-2">Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          // Short titles read better on the ad cards; details go in the description.
          maxLength={60}
          placeholder={
            kind === "wanted"
              ? "Looking for a 40 gallon breeder"
              : "Blue dream neocaridina, adult breeders"
          }
          className={inputClass}
        />
        <p className="mt-1 text-xs text-ocean-500">
          {title.length}/60 · Keep it short. Put the details in the description.
        </p>
      </div>

      <div>
        <label className="block text-sm text-ocean-300 mb-2">Category</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={inputClass}
        >
          <option value="" disabled>
            Select a category…
          </option>
          {CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>

        {LIVE_CATEGORIES.has(category) && (
          <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
            <p className="text-sm text-amber-200">
              Which species you can legally sell, move or rehome is set by your
              state, and it varies. Checking that for what you&apos;re posting
              is on you, not us.
            </p>
            <p className="mt-1.5 text-xs text-amber-200/70">
              Never release anything into the wild. See our{" "}
              <Link href="/rules" className="underline hover:text-amber-100">
                listing rules
              </Link>
              .
            </p>
          </div>
        )}
      </div>

      {/* Where */}
      <fieldset className="rounded-2xl border border-ocean-800/60 bg-ocean-900/30 p-5">
        <legend className="flex items-center gap-2 px-2 text-sm text-ocean-300">
          <MapPin className="w-4 h-4 text-ocean-500" />
          Where are you?
        </legend>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="listing-state"
              className="block text-xs font-mono uppercase tracking-wider text-ocean-500 mb-2"
            >
              1 · State
            </label>
            <select
              id="listing-state"
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              className={inputClass}
            >
              <option value="">Choose your state…</option>
              {states.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="listing-region"
              className={`block text-xs font-mono uppercase tracking-wider mb-2 ${
                stateCode ? "text-ocean-500" : "text-ocean-700"
              }`}
            >
              2 · Closest metro area
            </label>
            <select
              id="listing-region"
              value={regionId}
              onChange={(e) => setRegionId(e.target.value)}
              disabled={!stateCode}
              className={`${inputClass} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <option value="">
                {stateCode
                  ? `Choose an area in ${selectedStateName}…`
                  : "Choose your state first"}
              </option>
              {stateRegions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="listing-city"
              className="block text-xs font-mono uppercase tracking-wider text-ocean-500 mb-2"
            >
              3 · Your town — optional
            </label>
            <input
              id="listing-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              maxLength={60}
              placeholder="Roseville"
              className={inputClass}
            />
          </div>
        </div>

        {selectedRegionName ? (
          <p className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            Your ad will show in{" "}
            <span className="font-medium text-emerald-100">
              {selectedRegionName}
            </span>
            {city.trim() ? `, listed as ${city.trim()}` : ""}.
          </p>
        ) : (
          <p className="mt-4 text-xs text-ocean-500">
            Buyers browse by metro area, so this is what puts your ad in front
            of people near you. Your exact address is never shown.
          </p>
        )}
      </fieldset>

      {/* Price + condition */}
      {kind !== "wanted" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {kind === "sale" && (
            <div>
              <label className="block text-sm text-ocean-300 mb-2">
                Price (USD)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ocean-400">
                  $
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className={`${inputClass} pl-8`}
                />
              </div>
              <p className="text-xs text-ocean-500 mt-2">
                Leave it empty and your ad shows &ldquo;Make an offer&rdquo;.
              </p>
            </div>
          )}
          {/* "New" or "For parts" means nothing for a fish or a plant. */}
          {!isLive && (
          <div>
            <label className="block text-sm text-ocean-300 mb-2">
              Condition (optional)
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className={inputClass}
            >
              <option value="">Not specified</option>
              {CONDITIONS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          )}
        </div>
      )}

      {/* Photos */}
      <div>
        <label className="block text-sm text-ocean-300 mb-1">
          Photos ({photoCount}/{MAX_PHOTOS})
        </label>
        {/* Sellers were using screenshots of text lists as the cover, which looks broken in the grid. */}
        <p className="mb-2 text-xs text-ocean-500">
          Your first photo is the cover buyers see. Use a picture of the fish or item, not a screenshot of text. Put lists in the description.
        </p>

        {photoCount > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mb-3">
            {keptImages.map((url, i) => (
              <div
                key={url}
                className="relative aspect-square rounded-xl overflow-hidden border border-ocean-800/60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Photo ${i + 1}`}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setKeptImages((prev) => prev.filter((u) => u !== url))
                  }
                  className="absolute top-1.5 right-1.5 rounded-full bg-ocean-950/80 p-1.5 text-ocean-200 hover:text-white transition-colors"
                  aria-label="Remove photo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                {i === 0 && (
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ocean-950/80 px-2 py-0.5 text-[10px] uppercase tracking-wide text-ocean-200">
                    Cover
                  </span>
                )}
              </div>
            ))}

            {photos.map((photo, i) => (
              <div
                key={photo.preview}
                className="relative aspect-square rounded-xl overflow-hidden border border-ocean-800/60"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.preview}
                  alt={`Photo ${keptImages.length + i + 1}`}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(i)}
                  className="absolute top-1.5 right-1.5 rounded-full bg-ocean-950/80 p-1.5 text-ocean-200 hover:text-white transition-colors"
                  aria-label="Remove photo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                {keptImages.length === 0 && i === 0 && (
                  <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ocean-950/80 px-2 py-0.5 text-[10px] uppercase tracking-wide text-ocean-200">
                    Cover
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {photoCount < MAX_PHOTOS && (
          <label className="block cursor-pointer rounded-xl border border-dashed border-ocean-700/60 bg-ocean-900/40 hover:border-ocean-500 transition-colors overflow-hidden">
            {converting ? (
              <div className="h-32 flex flex-col items-center justify-center text-ocean-400">
                <Loader2 className="w-7 h-7 mb-2 animate-spin" />
                <span className="text-sm">Processing photos…</span>
              </div>
            ) : (
              <div className="h-32 flex flex-col items-center justify-center text-ocean-500">
                <ImagePlus className="w-7 h-7 mb-2" />
                <span className="text-sm">
                  {photoCount === 0 ? "Add photos" : "Add more"}
                </span>
              </div>
            )}
            <input
              type="file"
              accept="image/*,image/heic,image/heif,.heic,.heif,.HEIC,.HEIF"
              multiple
              onChange={handleFiles}
              className="hidden"
            />
          </label>
        )}
        <p className="text-xs text-ocean-500 mt-2">
          Listings with a clear photo get far more replies. The first one is the
          cover. iPhone HEIC photos are converted automatically.
        </p>
      </div>

      <div>
        <label className="block text-sm text-ocean-300 mb-2">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={6}
          placeholder={
            kind === "wanted"
              ? "What you're after, size, budget, how far you'll travel."
              : "Size, age, how long you've had it, why you're rehoming it, pickup details."
          }
          className={`${inputClass} resize-none`}
        />
      </div>

      {/* Contact */}
      <fieldset className="rounded-2xl border border-ocean-800/60 bg-ocean-900/30 p-5">
        <legend className="px-2 text-sm text-ocean-300">
          How people reach you
        </legend>

        <div className="flex items-start gap-3 rounded-xl border border-ocean-800/50 bg-ocean-950/40 px-4 py-3">
          <MessageCircle className="mt-0.5 w-4 h-4 shrink-0 text-emerald-400" />
          <span>
            <span className="block text-ocean-200 text-sm">
              Buyers message you here
            </span>
            <span className="block text-xs text-ocean-500">
              Always on. Your email address is never shown.
            </span>
          </span>
        </div>

        <p className="pt-4 pb-1 text-xs text-ocean-500">
          Optional, if you&apos;d rather people could also reach you directly:
        </p>

        <label className="flex items-start gap-3 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showEmail}
            onChange={(e) => setShowEmail(e.target.checked)}
            className="mt-1 accent-ocean-500"
          />
          <span>
            <span className="block text-ocean-200 text-sm">
              Show my email on the listing
            </span>
            <span className="block text-xs text-ocean-500">
              Anyone can see it, scrapers included.
            </span>
          </span>
        </label>

        <div className="pt-2">
          <label className="block text-xs text-ocean-500 mb-2">
            Phone number (optional, shown publicly)
          </label>
          <input
            type="tel"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            maxLength={30}
            placeholder="916-555-0148"
            className={inputClass}
          />
        </div>
      </fieldset>

      <p className="text-xs text-ocean-500">
        By posting you confirm this listing follows our{" "}
        <Link href="/rules" target="_blank" className="text-ocean-300 underline">
          listing rules
        </Link>
        : nothing endangered, protected or illegal in your state.
      </p>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={busy || converting}
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-ocean-600 text-white font-medium hover:bg-ocean-500 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {isEdit
            ? busy
              ? "Saving…"
              : "Save changes"
            : busy
              ? "Posting…"
              : "Post it, free"}
        </button>

        {isEdit ? (
          <Link
            href="/my/listings"
            className="text-sm text-ocean-400 hover:text-white transition-colors"
          >
            Cancel
          </Link>
        ) : (
          <p className="text-xs text-ocean-500">
            {LISTINGS_EXPIRE
              ? `Stays up for ${LISTING_LIFETIME_DAYS} days. Renew or delete it any time.`
              : "Stays up until you mark it sold or delete it."}
          </p>
        )}
      </div>
    </form>
  );
}

/** Members under 18 can read but not post here. */
export default function PostListingForm(props: React.ComponentProps<typeof PostListingFormInner>) {
  const teen = useIsTeen();
  if (teen) return <TeenNotice />;
  return <PostListingFormInner {...props} />;
}
