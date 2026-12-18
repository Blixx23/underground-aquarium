import { NextResponse } from "next/server";
import { siteSearch, isGroupKey } from "@/lib/search/site";
import { limit } from "@/lib/rateLimit";
import { CLUB_DIRECTORY_PUBLIC } from "@/lib/clubs/flags";
import { canViewDirectory } from "@/lib/clubs/directory";

/**
 * Site-wide search: GET /api/search?q=cherry+shrimp (add &type=people for one kind only)
 * Public data only. Identical queries are cached at the edge for a minute,
 * so a burst of people typing the same thing costs one database round trip.
 */
export async function GET(request: Request) {
  // Generous limit per address: these call paid map and search services.
  {
    const limited = await limit("search", request);
    if (limited) return limited;
  }
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const n = Number(searchParams.get("n")) || 5;
  // ?type=people (or species, stores...) searches just that kind of result.
  const type = searchParams.get("type");
  const only = isGroupKey(type) ? type : null;

  if (q.length < 2) return NextResponse.json({ q, groups: [], correctedTo: null });

  try {
    // Clubs are in everyone's results once the club build is public. Until then only admins
    // get them, and those answers aren't cached for anyone else.
    const signedIn = (request.headers.get("cookie") ?? "").includes("sb-");
    const adminClubs = !CLUB_DIRECTORY_PUBLIC && signedIn && (await canViewDirectory()).ok;
    const { groups, correctedTo } = await siteSearch(q, n, only, { clubs: CLUB_DIRECTORY_PUBLIC || adminClubs });
    return NextResponse.json(
      { q, groups, correctedTo },
      {
        headers: {
          "Cache-Control": adminClubs ? "private, no-store" : "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    console.error("Site search error:", err);
    return NextResponse.json({ q, groups: [], correctedTo: null });
  }
}
