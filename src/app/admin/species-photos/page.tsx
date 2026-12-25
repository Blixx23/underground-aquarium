import type { Metadata } from "next";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { PhotoReview } from "@/lib/species/photoCheckTypes";
import DecidedPhotos from "./DecidedPhotos";
import PhotoQueue, { type QueuePhoto, type LivePhoto } from "./PhotoQueue";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Species photos" };

export const dynamic = "force-dynamic";

/** Member photos waiting for a decision. The admin layout already checks is_admin. */
export default async function AdminSpeciesPhotosPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireAdmin();
  const { view } = await searchParams;
  const decided = view === "decided" || view === "used" || view === "rejected";
  const { data: rows } = await supabaseAdmin
    .from("species_photos")
    .select("id, species_id, user_id, url, width, height, caption, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);

  const pending = rows ?? [];
  const speciesIds = [...new Set(pending.map((r) => r.species_id as string))];
  const userIds = [...new Set(pending.map((r) => r.user_id as string))];

  const [{ data: species }, { data: profs }, { data: live }, { data: checks }] = await Promise.all([
    speciesIds.length
      ? supabaseAdmin.from("species").select("id, slug, common_name, scientific_name").in("id", speciesIds)
      : Promise.resolve({ data: [] as { id: string; slug: string; common_name: string; scientific_name: string | null }[] }),
    userIds.length
      ? supabaseAdmin.from("profiles").select("id, username, full_name").in("id", userIds)
      : Promise.resolve({ data: [] as { id: string; username: string | null; full_name: string | null }[] }),
    speciesIds.length
      ? supabaseAdmin
          .from("species_photos")
          .select("id, species_id, url, is_cover")
          .eq("status", "approved")
          .in("species_id", speciesIds)
          .order("reviewed_at", { ascending: true })
      : Promise.resolve({ data: [] as { id: string; species_id: string; url: string; is_cover: boolean }[] }),
    pending.length
      ? supabaseAdmin.from("species_photo_checks").select("photo_id, status, review").in("photo_id", pending.map((r) => r.id as string))
      : Promise.resolve({ data: [] as { photo_id: string; status: string; review: unknown }[] }),
  ]);

  const speciesMap = new Map((species ?? []).map((s) => [s.id as string, s]));
  const who = new Map((profs ?? []).map((p) => [p.id as string, p]));
  const liveBySpecies = new Map<string, LivePhoto[]>();
  for (const l of live ?? []) {
    const key = l.species_id as string;
    if (!liveBySpecies.has(key)) liveBySpecies.set(key, []);
    liveBySpecies.get(key)!.push({ id: l.id as string, url: l.url as string, is_cover: !!l.is_cover });
  }

  const reviews = new Map(
    (checks ?? []).filter((c) => c.status === "done" && c.review).map((c) => [c.photo_id as string, c.review as PhotoReview])
  );

  const queue: QueuePhoto[] = pending.map((r) => {
    const s = speciesMap.get(r.species_id as string);
    const p = who.get(r.user_id as string);
    return {
      id: r.id as string,
      url: r.url as string,
      width: r.width as number,
      height: r.height as number,
      caption: (r.caption as string | null) ?? null,
      created_at: r.created_at as string,
      species_slug: (s?.slug as string) ?? "",
      species_name: (s?.common_name as string) ?? "Unknown species",
      scientific_name: (s?.scientific_name as string | null) ?? null,
      username: (p?.username as string | null) ?? null,
      full_name: (p?.full_name as string | null) ?? null,
      live: liveBySpecies.get(r.species_id as string) ?? [],
      ai: reviews.get(r.id as string) ?? null,
    };
  });

  return (
    <main className="min-h-screen px-6 pb-20 pt-28">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-1 font-display text-3xl text-white">Species photos</h1>
        <p className="mb-8 text-ocean-400">
          Photos members took of their own fish. Only use the sharp, well lit, correctly identified ones: up to 5 per
          species. <strong className="text-white">Use it</strong> puts it on the species page with their name, gives
          them 50 bubbles and counts toward their Species Photographer trophies. A rejection needs a reason; they see
          it. The AI looks at every photo first and says if it's the right fish. It can be wrong, so you still decide.
        </p>
        <nav aria-label="Photos" className="mb-6 flex flex-wrap gap-2">
          {[
            { key: "waiting", label: `Waiting (${queue.length})`, href: "/admin/species-photos" },
            { key: "decided", label: "All decided", href: "/admin/species-photos?view=decided" },
            { key: "used", label: "Used", href: "/admin/species-photos?view=used" },
            { key: "rejected", label: "Turned down", href: "/admin/species-photos?view=rejected" },
          ].map((t) => {
            const on = t.key === (decided ? view : "waiting");
            return (
              <Link
                key={t.key}
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={`rounded-xl border px-3 py-1.5 text-sm ${
                  on ? "border-ocean-500 bg-ocean-800 text-white" : "border-ocean-800/60 text-ocean-300 hover:text-white"
                }`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        {decided ? <DecidedPhotos only={view === "used" || view === "rejected" ? view : null} /> : <PhotoQueue initial={queue} />}
      </div>
    </main>
  );
}
