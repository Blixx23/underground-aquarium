import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClubViewer, readFeatures } from "@/lib/clubs/site";
import { checkinAllowed } from "@/lib/clubs/meetings";
import {
  NEAR_KM,
  codeFor,
  codeIsValid,
  currentWindow,
  distanceKm,
  maybeVerifyFromCheckins,
  rough,
  secondsLeft,
} from "@/lib/clubs/checkin";

/**
 * Meeting check-ins.
 *   start   { clubId, eventId?, lat?, lng? }   officer opens check-in (closes any open one)
 *   status  { sessionId }                      officer screen: current code, who's checked in
 *   close   { sessionId }                      officer ends check-in
 *   checkin { sessionId, code, lat?, lng? }    member scans the QR code
 *   checkin_poster { clubSlug }                member scans the printed poster (Promote tab): works while
 *                                              check-in is open, but doesn't count toward Verified
 */

type Body = {
  action?: string;
  clubId?: string;
  eventId?: string | null;
  sessionId?: string;
  code?: string;
  lat?: number | null;
  lng?: number | null;
  clubSlug?: string;
};

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function POST(req: Request) {
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return err("Invalid request.");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);
  const action = b.action ?? "";

  // Find the club and session this is about.
  type Session = {
    id: string;
    club_id: string;
    secret: string;
    anchor_lat: number | null;
    anchor_lng: number | null;
    closes_at: string;
    closed_at: string | null;
  };
  let session: Session | null = null;
  let clubId = b.clubId ?? null;
  if (action === "checkin_poster") {
    // The poster never changes, so it finds whatever check-in the club has open right now.
    const { data: c } = await supabaseAdmin.from("clubs").select("id").eq("slug", b.clubSlug ?? "").maybeSingle();
    if (!c) return err("Club not found.", 404);
    const { data } = await supabaseAdmin
      .from("club_checkin_sessions")
      .select("id, club_id, secret, anchor_lat, anchor_lng, closes_at, closed_at")
      .eq("club_id", c.id)
      .is("closed_at", null)
      .gt("closes_at", new Date().toISOString())
      .order("opened_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!data) return err("Check-in isn't open right now. An officer opens it at the start of the meeting.", 404);
    session = data as Session;
    clubId = c.id as string;
  } else if (action !== "start") {
    const { data } = await supabaseAdmin
      .from("club_checkin_sessions")
      .select("id, club_id, secret, anchor_lat, anchor_lng, closes_at, closed_at")
      .eq("id", b.sessionId ?? "")
      .maybeSingle();
    if (!data) return err("That check-in isn't open.", 404);
    session = data as Session;
    clubId = data.club_id as string;
  }
  if (!clubId) return err("Club not found.", 404);

  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("id, name, slug, features, verified_at")
    .eq("id", clubId)
    .maybeSingle();
  if (!club) return err("Club not found.", 404);
  if (!readFeatures(club.features).beta) return err("Check-ins aren't on for this club yet.", 403);
  const viewer = await getClubViewer(club.id, user.id);
  const open = (s: Session) => !s.closed_at && new Date(s.closes_at).getTime() > Date.now();

  switch (action) {
    case "start": {
      if (!viewer.isOfficer) return err("Only officers can start check-in.", 403);
      const now = new Date().toISOString();
      // Which scheduled meeting this is for (none for an unscheduled get-together).
      let eventId: string | null = null;
      if (b.eventId) {
        const { data: ev } = await supabaseAdmin
          .from("events")
          .select("id, starts_at")
          .eq("id", b.eventId)
          .eq("host_club_id", club.id)
          .eq("status", "published")
          .maybeSingle();
        if (!ev) return err("That meeting isn't on your calendar anymore.", 404);
        if (!checkinAllowed(ev.starts_at as string)) return err("Check-in opens the day of the meeting.");
        eventId = ev.id as string;
      }
      // One open check-in per club at a time.
      await supabaseAdmin
        .from("club_checkin_sessions")
        .update({ closed_at: now })
        .eq("club_id", club.id)
        .is("closed_at", null);
      // Ended it too early? Starting the same meeting again carries on with the same list.
      if (eventId) {
        const { data: before } = await supabaseAdmin
          .from("club_checkin_sessions")
          .select("id")
          .eq("club_id", club.id)
          .eq("event_id", eventId)
          .order("opened_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (before) {
          const { error: e } = await supabaseAdmin
            .from("club_checkin_sessions")
            .update({ closed_at: null, closes_at: new Date(Date.now() + 3 * 3600_000).toISOString() })
            .eq("id", before.id);
          if (e) return err(e.message, 500);
          return NextResponse.json({ ok: true, sessionId: before.id });
        }
      }
      const { data, error } = await supabaseAdmin
        .from("club_checkin_sessions")
        .insert({
          club_id: club.id,
          event_id: eventId,
          started_by: user.id,
          anchor_lat: rough(b.lat),
          anchor_lng: rough(b.lng),
        })
        .select("id")
        .single();
      if (error || !data) return err(error?.message ?? "Couldn't start check-in.", 500);
      return NextResponse.json({ ok: true, sessionId: data.id });
    }

    case "status": {
      if (!viewer.isOfficer) return err("Only officers can see this.", 403);
      const { data: rows } = await supabaseAdmin
        .from("club_checkins")
        .select("user_id, near, created_at")
        .eq("session_id", session!.id)
        .order("created_at", { ascending: false });
      const ids = (rows ?? []).map((r) => r.user_id as string);
      const { data: people } = ids.length
        ? await supabaseAdmin.from("profiles").select("id, full_name, username").in("id", ids)
        : { data: [] as { id: string; full_name: string | null; username: string | null }[] };
      const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name || p.username || "Member") as string]));
      const isOpen = open(session!);
      return NextResponse.json({
        ok: true,
        open: isOpen,
        code: isOpen ? codeFor(session!.secret, currentWindow()) : null,
        secondsLeft: secondsLeft(),
        closesAt: session!.closes_at,
        verified: !!club.verified_at,
        checkins: (rows ?? []).map((r) => ({
          name: names.get(r.user_id as string) ?? "Member",
          near: r.near as boolean | null,
          at: r.created_at as string,
        })),
      });
    }

    case "close": {
      if (!viewer.isOfficer) return err("Only officers can end check-in.", 403);
      await supabaseAdmin
        .from("club_checkin_sessions")
        .update({ closed_at: new Date().toISOString() })
        .eq("id", session!.id);
      return NextResponse.json({ ok: true });
    }

    case "checkin": {
      if (!open(session!)) return err("Check-in for this meeting has ended.");
      if (!codeIsValid(session!.secret, String(b.code ?? ""))) {
        return err("That code has changed. Scan the code on the screen again.");
      }
      if (!viewer.isMember) {
        return err(`You need to be a member of ${club.name} to check in. Ask an officer to add you.`, 403);
      }
      // Near or not, worked out now. The member's own spot is never stored.
      const lat = rough(b.lat);
      const lng = rough(b.lng);
      let near: boolean | null = null;
      if (lat !== null && lng !== null && session!.anchor_lat !== null && session!.anchor_lng !== null) {
        near = distanceKm(Number(session!.anchor_lat), Number(session!.anchor_lng), lat, lng) <= NEAR_KM;
      }
      const { error } = await supabaseAdmin
        .from("club_checkins")
        .upsert(
          { session_id: session!.id, club_id: club.id, user_id: user.id, near },
          { onConflict: "session_id,user_id", ignoreDuplicates: true }
        );
      if (error) return err(error.message, 500);
      const justVerified = await maybeVerifyFromCheckins(club.id, session!.id);
      return NextResponse.json({ ok: true, clubName: club.name, clubSlug: club.slug, justVerified });
    }

    case "checkin_poster": {
      if (!viewer.isMember) {
        return err(`You need to be a member of ${club.name} to check in. Ask an officer to add you.`, 403);
      }
      const { error } = await supabaseAdmin
        .from("club_checkins")
        .upsert(
          { session_id: session!.id, club_id: club.id, user_id: user.id, via: "poster" },
          { onConflict: "session_id,user_id", ignoreDuplicates: true }
        );
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true, clubName: club.name, clubSlug: club.slug, justVerified: false });
    }

    default:
      return err("Unknown action.");
  }
}
