import Link from "next/link";
import { Star } from "lucide-react";
import { supabasePublic } from "@/lib/supabase/public";
import Avatar from "@/components/profile/Avatar";
import type { Rating } from "@/lib/deals/reviews";
import { Stars } from "./Stars";
import ReportMemberReview from "./ReportMemberReview";

/** The Reviews tab on a profile. Says who wrote each one and whether they bought or sold, never which item. */
export default async function MemberReviews({
  profileId,
  name,
  rating,
  viewerId,
}: {
  profileId: string;
  name: string;
  rating: Rating | null;
  viewerId: string | null;
}) {
  // Signed-out key on purpose: the database only hands it reviews that are showing.
  const { data } = await supabasePublic
    .from("deal_reviews")
    .select("id, reviewer_id, reviewer_role, rating, body, created_at")
    .eq("subject_id", profileId)
    .order("visible_at", { ascending: false })
    .limit(100);
  const reviews = (data ?? []) as {
    id: string;
    reviewer_id: string | null;
    reviewer_role: "buyer" | "seller";
    rating: number;
    body: string | null;
    created_at: string;
  }[];
  if (!reviews.length) {
    return (
      <p className="py-16 text-center text-ocean-400">
        {name} has no reviews yet. They come from classified deals, once both people confirm.
      </p>
    );
  }
  const ids = [...new Set(reviews.map((r) => r.reviewer_id).filter((x): x is string => !!x))];
  const { data: people } = await supabasePublic.from("profiles").select("id, username, avatar_url, deleted_at").in("id", ids);
  const byId = new Map(
    ((people ?? []) as { id: string; username: string | null; avatar_url: string | null; deleted_at: string | null }[]).map((p) => [p.id, p])
  );

  return (
    <div className="max-w-2xl">
      {rating && (
        <p className="mb-4 flex items-center gap-2 text-ocean-300">
          <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
          <span className="text-xl font-semibold text-white">{rating.average.toFixed(1)}</span>
          from {rating.reviews} {rating.reviews === 1 ? "review" : "reviews"}
        </p>
      )}
      <ul className="space-y-3">
        {reviews.map((r) => {
          const p = r.reviewer_id ? byId.get(r.reviewer_id) : undefined;
          const who = p && !p.deleted_at ? p.username : null;
          return (
            <li key={r.id} className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4">
              <div className="flex items-center gap-3">
                <Avatar name={who ?? "Former member"} src={who ? p!.avatar_url : null} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {who ? (
                      <Link href={`/u/${who}`} className="font-medium text-white hover:text-ocean-200">
                        {who}
                      </Link>
                    ) : (
                      <span className="text-ocean-300">Former member</span>
                    )}
                    <span className="text-ocean-500"> · {r.reviewer_role === "buyer" ? "bought from" : "sold to"} {name}</span>
                  </p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <Stars n={r.rating} />
                    <span className="text-xs text-ocean-500">
                      {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                    </span>
                  </div>
                </div>
              </div>
              {r.body && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-ocean-100">{r.body}</p>}
              {viewerId && viewerId !== r.reviewer_id && <ReportMemberReview reviewId={r.id} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
