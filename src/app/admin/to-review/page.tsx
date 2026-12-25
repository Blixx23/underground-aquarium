import type { Metadata } from "next";
import ReviewList from "@/components/admin/ReviewList";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · To review" };
export const dynamic = "force-dynamic";

/** Everything members sent in for the site, in one list. The admin layout already checks is_admin. */
export default async function ToReviewPage() {
  await requireAdmin();
  return (
    <main>
      <h1>To review</h1>
      <p className="mb-6 text-slate-600">
        What members sent in: events, species requests, photos, breeding videos and glossary terms. Work down the page.
      </p>
      <ReviewList keys={["events", "species", "photos", "videos", "glossary"]} empty="You're caught up. Nothing members sent in is waiting." />
    </main>
  );
}
