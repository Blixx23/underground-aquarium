import type { Metadata } from "next";
import { supabaseAdmin } from "@/lib/supabase/admin";
import MuteAll from "./MuteAll";
import VideosWaiting from "./Waiting";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Breeding videos" };

export const dynamic = "force-dynamic";

/** Breeding videos waiting for a decision. The admin layout already checks is_admin. */
export default async function AdminSpeciesVideosPage() {
  await requireAdmin();
  const { count: converting } = await supabaseAdmin.from("species_videos").select("id", { count: "exact", head: true }).eq("status", "processing");

  return (
    <main className="min-h-screen px-6 pb-20 pt-28">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-1 font-display text-3xl text-white">Breeding videos</h1>
        <p className="mb-2 text-ocean-400">
          Clips members filmed of courtship, spawning, eggs or fry. Each one has already been converted into the
          site&apos;s own copy. Use only the clear, steady, correctly identified ones: up to 3 per species.{" "}
          <strong className="text-white">Use it</strong> gives it its own watch page, puts it on the species page, and
          gives them 75 bubbles toward their Videographer trophies. A rejection needs a reason; they see it.
        </p>
        <MuteAll />
        {(converting ?? 0) > 0 && (
          <p className="mb-6 text-sm text-amber-300">
            {converting} more {converting === 1 ? "is" : "are"} still converting and will show up here when done.
          </p>
        )}
        <div className="mt-6">
          <VideosWaiting />
        </div>
      </div>
    </main>
  );
}
