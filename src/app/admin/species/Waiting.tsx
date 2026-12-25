import { supabaseAdmin } from "@/lib/supabase/admin";
import AdminSpeciesList, { type QueueSuggestion, type LibraryFish } from "./AdminSpeciesList";
import { findCandidates, loadLibrary } from "@/lib/species/library";
import type { AiReview } from "@/lib/species/fields";

/** Fish members asked us to add. */
export default async function SpeciesWaiting() {
  const [{ data: rows }, fullLibrary] = await Promise.all([
    supabaseAdmin
      .from("species_suggestions")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    loadLibrary(),
  ]);

  const list = (rows ?? []) as Record<string, unknown>[];
  const library: LibraryFish[] = fullLibrary.map((e) => ({
    slug: e.slug,
    common_name: e.common_name,
    scientific_name: e.scientific_name,
    also_known_as: e.also_known_as,
    group_name: e.group_name,
  }));
  const groups = [...new Set(library.map((f) => f.group_name).filter((g): g is string => !!g))].sort();

  const ids = [...new Set(list.map((r) => r.suggester_id as string | null).filter((x): x is string => !!x))];
  const who = new Map<string, { username: string | null; full_name: string | null }>();
  if (ids.length > 0) {
    const { data: profs } = await supabaseAdmin.from("profiles").select("id, username, full_name").in("id", ids);
    for (const p of profs ?? []) who.set(p.id as string, { username: p.username, full_name: p.full_name });
  }

  const queue: QueueSuggestion[] = list.map((r) => {
    const sid = r.suggester_id as string | null;
    // Fish already in the library that could be what they meant (plurals,
    // genus, group and hobby nicknames all count), so "Corydora" finds the
    // cory cats even before the AI check finishes.
    const matches = findCandidates(fullLibrary, {
      common_name: r.common_name as string,
      scientific_name: (r.scientific_name as string | null) ?? null,
    }, 6).map((m) => ({ slug: m.entry.slug, common_name: m.entry.common_name }));
    return {
      id: r.id as string,
      common_name: r.common_name as string,
      scientific_name: (r.scientific_name as string | null) ?? null,
      note: (r.note as string | null) ?? null,
      created_at: (r.created_at as string | null) ?? null,
      suggester_username: sid ? who.get(sid)?.username ?? null : null,
      suggester_name: sid ? who.get(sid)?.full_name ?? null : null,
      matches,
      ai: (r.ai_review as AiReview | null | undefined) ?? null,
    };
  });

  return (
    <AdminSpeciesList initialSuggestions={queue} groups={groups} library={library} />
  );
}
