import type { Metadata } from "next";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import DecidedPhotos from "./DecidedPhotos";
import PhotosWaiting from "./Waiting";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Species photos" };

export const dynamic = "force-dynamic";

/** Member photos waiting for a decision. The admin layout already checks is_admin. */
export default async function AdminSpeciesPhotosPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireAdmin();
  const { view } = await searchParams;
  const decided = view === "decided" || view === "used" || view === "rejected";
  const { count } = await supabaseAdmin.from("species_photos").select("id", { count: "exact", head: true }).eq("status", "pending");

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
            { key: "waiting", label: `Waiting (${count ?? 0})`, href: "/admin/species-photos" },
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
        {decided ? <DecidedPhotos only={view === "used" || view === "rejected" ? view : null} /> : <PhotosWaiting />}
      </div>
    </main>
  );
}
