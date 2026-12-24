import { NextResponse, after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { checkAndNotify } from "@/lib/species/photoCheck";

export const dynamic = "force-dynamic";
// The check runs after the reply, inside this function's time.
export const maxDuration = 180;

/**
 * Called by the photo form right after a member sends one: the AI looks at it
 * and the admins are told. It only ever checks the caller's own newest photo,
 * once, so it can't be used to run up the bill. If this never runs, the
 * hourly sweep (sweepPhotoChecks) picks the photo up.
 */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });

  const { data: newest } = await supabaseAdmin
    .from("species_photos")
    .select("id, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const fresh = newest && Date.now() - new Date(newest.created_at as string).getTime() < 10 * 60_000;
  if (!newest || !fresh || newest.status !== "pending") return NextResponse.json({ ok: true, queued: false });

  const id = newest.id as string;
  after(async () => {
    await checkAndNotify(id).catch((e) => console.error("[species photo check]", e));
  });
  return NextResponse.json({ ok: true, queued: true });
}
