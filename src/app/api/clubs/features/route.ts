import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClubViewer, readFeatures } from "@/lib/clubs/site";

/**
 * Officers switch the club's feed rules. Only these keys can be changed here; the test
 * and beta switches stay with admins.  Body: { clubId, post_approval?, officers_post_only? }
 */
const ALLOWED = ["post_approval", "officers_post_only", "join_approval"] as const;

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const { data: club } = await supabaseAdmin.from("clubs").select("id, features").eq("id", String(b.clubId ?? "")).maybeSingle();
  if (!club) return NextResponse.json({ error: "Club not found." }, { status: 404 });
  const viewer = await getClubViewer(club.id, user.id);
  if (!viewer.isOfficer) return NextResponse.json({ error: "Only officers can change this." }, { status: 403 });
  const next: Record<string, unknown> = { ...readFeatures(club.features) };
  for (const k of ALLOWED) if (typeof b[k] === "boolean") next[k] = b[k];
  const { error } = await supabaseAdmin.from("clubs").update({ features: next }).eq("id", club.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
