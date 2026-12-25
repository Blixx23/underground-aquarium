import AdminReviewsList from "./AdminReviewsList";
import MemberReviewsAdmin from "./MemberReviewsAdmin";
import { loadReviews } from "./load";

/** Only the reviews that need a decision: shop reviews and members' reviews of each other. */
export default async function ReviewsWaiting() {
  const { needsLook, memberReviews } = await loadReviews({ waitingOnly: true });
  const members = (memberReviews ?? []).filter((r) => r.reports.length > 0);
  return (
    <div className="space-y-3">
      {needsLook.length > 0 && <AdminReviewsList needsLook={needsLook} recent={[]} removed={[]} searched="" waitingOnly />}
      {members.length > 0 && <MemberReviewsAdmin items={members} waitingOnly />}
    </div>
  );
}
