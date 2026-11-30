import { NextResponse } from "next/server";
import { loadBuilderSpecies } from "@/lib/tankBuilder/species";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * The Tank Builder's fish library, as one cached file. It used to be written
 * into the page itself (376 KB of a 484 KB page), so phones had to download
 * and read every fish before the first tap worked. Now the page shows at
 * once and fetches this right after; the CDN serves it from cache.
 */
export const revalidate = 3600;

export async function GET() {
  const species = await loadBuilderSpecies();

  // One approved photo per fish (the chosen cover first), for the search
  // results and the fish list.
  const photoBySlug = new Map<string, string>();
  const { data: photos } = await supabaseAdmin
    .from("species_photos")
    .select("url, is_cover, species(slug)")
    .eq("status", "approved")
    .order("is_cover", { ascending: false });
  for (const p of (photos ?? []) as unknown as { url: string; species: { slug: string } | null }[]) {
    const slug = p.species?.slug;
    if (slug && !photoBySlug.has(slug)) photoBySlug.set(slug, p.url);
  }
  for (const s of species) {
    const url = photoBySlug.get(s.slug);
    if (url) s.photo = url;
  }

  return NextResponse.json(
    { species },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } }
  );
}
