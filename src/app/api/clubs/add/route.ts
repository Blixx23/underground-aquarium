import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canViewDirectory, validState } from "@/lib/clubs/directory";
import { OVER_LIMIT, TEEN_CLUB_OWNER, clubNameKey, openClub, overClaimLimit, type KnownRow } from "@/lib/clubs/claims";
import { isTeen } from "@/lib/age/server";
import { slugify } from "@/lib/auctions/shared";
import { limit } from "@/lib/rateLimit";

/**
 * A club that isn't on our list. Body: { name, city, state, role, notListed? }
 * Clubs with a similar name in the same state are offered first; `notListed` means the person
 * looked and theirs isn't one of them. The page opens right away; the club shows in the public
 * directory once an admin has had a look (listed = false until then).
 */
function err(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);
  const view = await canViewDirectory();
  if (!view.ok) return err("Not found.", 404);
  const slow = await limit("clubClaim", req, user.id);
  if (slow) return slow;
  if (await isTeen(user.id)) return err(TEEN_CLUB_OWNER, 403);

  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const name = text(b.name, 80);
  const city = text(b.city, 60);
  const role = text(b.role, 60);
  const state = validState(text(b.state, 2));
  if (name.length < 4) return err("Enter your club's full name.");
  if (/https?:|www\.|\.com\b|@/i.test(name)) return err("Just the club's name, please. No links or emails.");
  if (!city) return err("Enter the town your club meets in.");
  if (!state) return err("Pick your state.");
  if (!role) return err("Tell us your role in the club.");
  if (!view.isAdmin && (await overClaimLimit(user.id))) return err(OVER_LIMIT);

  // Same club already on the list?
  const { data: inState } = await supabaseAdmin
    .from("known_clubs")
    .select("slug, name, city, region, claimed_club_id")
    .eq("region", state)
    .eq("hidden", false);
  const key = clubNameKey(name);
  const same = (inState ?? []).find((c) => (c.name as string).trim().toLowerCase() === name.toLowerCase());
  const close = (inState ?? []).filter((c) => {
    const k = clubNameKey(c.name as string);
    return c === same || (key && k && (k === key || k.includes(key) || key.includes(k)));
  });
  const shape = (c: { slug: unknown; name: unknown; city: unknown; claimed_club_id: unknown }) => ({
    name: c.name,
    city: c.city,
    href: `/clubs/${state.toLowerCase()}/${c.slug}`,
    claimed: !!c.claimed_club_id,
  });
  if (same) return err("That club is already on our list.", 409, { matches: [shape(same)], exact: true });
  if (close.length && b.notListed !== true) return err("Is it one of these?", 409, { matches: close.slice(0, 6).map(shape) });

  const base = slugify(name) || "club";
  let slug = base;
  for (let i = 0; i < 20; i++) {
    const { data: taken } = await supabaseAdmin.from("known_clubs").select("id").eq("slug", slug).maybeSingle();
    if (!taken) break;
    slug = i === 0 ? `${base}-${state.toLowerCase()}` : `${base}-${state.toLowerCase()}-${i + 1}`;
  }
  const { data: known, error } = await supabaseAdmin
    .from("known_clubs")
    .insert({ slug, name, city, region: state, country: "US", source: "member", listed: false })
    .select("id, slug, name, city, region")
    .single();
  if (error || !known) return err("Couldn't add the club. Try again.", 500);

  const opened = await openClub(known as KnownRow, user.id, role, "new");
  if (!opened.ok) {
    await supabaseAdmin.from("known_clubs").delete().eq("id", known.id);
    return err(opened.error, opened.status);
  }
  return NextResponse.json({ ok: true, slug: opened.slug });
}
