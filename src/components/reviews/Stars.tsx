import Link from "next/link";
import { Star } from "lucide-react";

/** Five small stars, filled up to n. */
export function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex shrink-0" role="img" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`h-3.5 w-3.5 ${i <= n ? "fill-amber-400 text-amber-400" : "text-ocean-600"}`} />
      ))}
    </span>
  );
}

/** "★ 4.9 (12)": a member's average from finished deals, linking to the reviews. Nothing when they have none. */
export function RatingBadge({
  rating,
  username,
  className = "",
}: {
  rating: { average: number; reviews: number } | null | undefined;
  username: string | null | undefined;
  className?: string;
}) {
  if (!rating || !rating.reviews || !username) return null;
  return (
    <Link
      href={`/u/${username}?tab=reviews`}
      aria-label={`Rated ${rating.average.toFixed(1)} out of 5 from ${rating.reviews} ${rating.reviews === 1 ? "review" : "reviews"}`}
      className={`inline-flex items-center gap-1 whitespace-nowrap text-ocean-300 transition-colors hover:text-white ${className}`}
    >
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
      <span className="font-medium text-white">{rating.average.toFixed(1)}</span>
      <span>({rating.reviews})</span>
    </Link>
  );
}
