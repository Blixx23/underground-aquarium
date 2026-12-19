import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClubViewer } from "@/lib/clubs/site";
import { meetingWhen } from "@/lib/clubs/meetings";
import CheckinClient, { type CheckinMeeting } from "./CheckinClient";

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

  // Name the meeting before they tap, so nobody wonders what they're checking in to. The
  // API does its own checks; this is only for show, and only for the club's members.
  const { data: club } = await supabaseAdmin.from("clubs").select("id").eq("slug", slug).maybeSingle();
  let meeting: CheckinMeeting | null = null;
  let closed: string | null = null;
  if (club && (await getClubViewer(club.id as string, user.id)).isMember) {
    let q = supabaseAdmin
      .from("club_checkin_sessions")
      .select("id, event_id")
      .eq("club_id", club.id)
      .is("closed_at", null)
      .gt("closes_at", new Date().toISOString());
    if (!poster && /^[0-9a-f-]{36}$/i.test(s ?? "")) q = q.eq("id", s as string);
    const { data: open } = await q.order("opened_at", { ascending: false }).limit(1).maybeSingle();
    const cols = "title, starts_at, timezone, venue_name";
    if (open?.event_id) {
      const { data: e } = await supabaseAdmin.from("events").select(cols).eq("id", open.event_id).maybeSingle();
      if (e) meeting = { title: e.title as string, when: meetingWhen(e.starts_at as string, e.timezone as string | null), where: e.venue_name as string | null };
    } else if (!open) {
      const { data: e } = await supabaseAdmin
        .from("events")
        .select(cols)
        .eq("host_club_id", club.id)
        .eq("status", "published")
        .or("event_type.is.null,event_type.neq.event")
        .gt("starts_at", new Date().toISOString())
        .order("starts_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      closed = e ? `Next meeting: ${e.title}, ${meetingWhen(e.starts_at as string, e.timezone as string | null)}.` : "";
    }
  }
  return (
    <CheckinClient sessionId={s ?? ""} code={c ?? ""} clubSlug={poster ? slug : null} meeting={meeting} closed={closed} />
  );
}
