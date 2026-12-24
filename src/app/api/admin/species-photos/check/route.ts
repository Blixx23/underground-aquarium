import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkSpeciesPhoto } from "@/lib/species/photoCheck";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Admin only: run (or run again) the AI check on one waiting photo. */
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as { id?: string; force?: boolean };
  if (!body.id || typeof body.id !== "string") return NextResponse.json({ error: "Missing photo." }, { status: 400 });
  return NextResponse.json(await checkSpeciesPhoto(body.id, { force: !!body.force }));
}
