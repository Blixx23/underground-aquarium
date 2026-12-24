import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { AdminMemberReview } from "@/app/admin/reviews/MemberReviewsAdmin";

const COLS = "id, reviewer_id, subject_id, rating, body, created_at, visible_at, status, removed_reason";
type Row = {
  id: string;
  reviewer_id: string | null;
  subject_id: string;
  rating: number;
  body: string | null;
  created_at: string;
  visible_at: string;
  status: string;
  removed_reason: string | null;
};

/** Reported member reviews, then the latest ones, for /admin/reviews. Null until 0122 has been run. */
export async function adminMemberReviews(): Promise<AdminMemberReview[] | null> {
  const [{ data: reportRows, error: repErr }, { data: latest, error }] = await Promise.all([
    supabaseAdmin
      .from("review_reports")
      .select("review_id, reporter_id, reason, details")
      .eq("source", "member")
      .eq("status", "open")
      .order("created_at", { ascending: true })
      .limit(200),
    supabaseAdmin.from("deal_reviews").select(COLS).order("created_at", { ascending: false }).limit(30),
  ]);
  if (repErr || error) return null;
  const reports = (reportRows ?? []) as { review_id: string; reporter_id: string | null; reason: string; details: string | null }[];
  const reportedIds = [...new Set(reports.map((r) => r.review_id))];
  const { data: reported } = reportedIds.length
    ? await supabaseAdmin.from("deal_reviews").select(COLS).in("id", reportedIds)
    : { data: [] };
  const rows = [...((reported ?? []) as Row[]), ...((latest ?? []) as Row[]).filter((r) => !reportedIds.includes(r.id))];

  const people = [...new Set([...rows.flatMap((r) => [r.reviewer_id, r.subject_id]), ...reports.map((r) => r.reporter_id)])].filter(
    (x): x is string => !!x
  );
  const { data: profiles } = people.length
    ? await supabaseAdmin.from("profiles").select("id, username").in("id", people)
    : { data: [] };
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.username as string | null) ?? "member"]));

  return rows.map((r) => ({
    id: r.id,
    reviewer: r.reviewer_id ? names.get(r.reviewer_id) ?? null : null,
    subject: names.get(r.subject_id) ?? "member",
    rating: r.rating,
    body: r.body,
    createdAt: r.created_at,
    removedReason: r.status === "removed" ? r.removed_reason ?? "other" : null,
    hidden: new Date(r.visible_at).getTime() > Date.now(),
    reports: reports
      .filter((x) => x.review_id === r.id)
      .map((x) => ({ reason: x.reason, details: x.details, reporter: (x.reporter_id && names.get(x.reporter_id)) || "A member" })),
  }));
}
