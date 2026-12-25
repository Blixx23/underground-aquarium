import type { Metadata } from "next";
import { clubClaims } from "@/lib/admin/clubClaims";
import ClubClaims from "./ClubClaims";
import { requireAdmin } from "@/lib/admin/requireAdmin";

export const metadata: Metadata = { title: "Admin · Clubs" };
export const dynamic = "force-dynamic";

/** Clubs people claimed or added. The admin layout already checks is_admin. */
export default async function AdminClubsPage() {
  await requireAdmin();
  const { rows, failed } = await clubClaims();

  return (
    <main className="min-h-screen px-6 pb-20 pt-28">
      <div className="mx-auto max-w-3xl">
        <h1 className="mb-1 font-display text-3xl text-white">Clubs</h1>
        <p className="mb-8 text-ocean-400">
          Everyone who claimed a club or added one. Their page works right away; this is where you check it&apos;s really
          theirs. <strong className="text-white">Undo</strong> closes the page, stops its payments and auctions, and lets
          someone else claim the club. Nothing is deleted, so you can put it back.
        </p>
        {failed ? (
          <p className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            This needs a small database update first. Run 0128_club_claims_and_owner.sql in Supabase.
          </p>
        ) : (
          <ClubClaims rows={rows} />
        )}
      </div>
    </main>
  );
}
