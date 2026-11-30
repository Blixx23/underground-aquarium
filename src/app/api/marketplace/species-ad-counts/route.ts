import { NextResponse } from "next/server";
import { adsForSpecies } from "@/lib/marketplace/speciesAds";

export const dynamic = "force-dynamic";

/**
 * How many live classified ads mention each fish, for the Tank Builder's
 * "Find these fish for sale" chips. ?slugs=neon-tetra,panda-cory (up to 12).
 * Uses the same matching as each species page's "For sale near you".
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("slugs") ?? "";
  const slugs = [...new Set(raw.split(","))].filter((s) => /^[a-z0-9-]{1,120}$/.test(s)).slice(0, 12);
  const counts: Record<string, number> = {};
  await Promise.all(
    slugs.map(async (slug) => {
      const ads = await adsForSpecies({ slug }).catch(() => []);
      counts[slug] = ads.length;
    })
  );
  return NextResponse.json(
    { counts },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
  );
}
