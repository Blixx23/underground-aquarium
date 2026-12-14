import { notFound } from "next/navigation";
import { SOCIETY_SLUG } from "@/lib/config";

// The breeder award pages (submit, review, point list, title ladder) belong to the
// Society only. Local clubs run their own programs, so for them these pages don't exist.
export default async function ClubAwardsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (slug !== SOCIETY_SLUG) notFound();
  return <>{children}</>;
}
