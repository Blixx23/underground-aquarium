import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import CheckinClient from "./CheckinClient";

export const metadata: Metadata = { title: "Meeting check-in", robots: { index: false, follow: false } };

// Where the meeting QR code goes. Signed-out members sign in first and come straight back.
export default async function CheckinPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ s?: string; c?: string }>;
}) {
  const { slug } = await params;
  const { s, c } = await searchParams;
  // No code in the link means it came from the printed poster.
  const poster = !s && !c;
  const here = poster ? `/c/${slug}/checkin` : `/c/${slug}/checkin?s=${encodeURIComponent(s ?? "")}&c=${encodeURIComponent(c ?? "")}`;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(here)}`);
  return <CheckinClient sessionId={s ?? ""} code={c ?? ""} clubSlug={poster ? slug : null} />;
}
