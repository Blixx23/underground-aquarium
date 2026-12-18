import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import AnswerInvite from "./AnswerInvite";

export const metadata: Metadata = { title: "Family plan invite", robots: { index: false, follow: false } };

/** Someone was added to a family plan: they say yes or no here before joining the club. */
export default async function FamilyInvitePage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/c/${slug}/family/${id}`)}`);

  const { data: inv } = await supabaseAdmin
    .from("club_family_invites")
    .select("id, club_id, primary_member_id, user_id, status")
    .eq("id", id)
    .maybeSingle();
  if (!inv || inv.user_id !== user.id) notFound();
  const [{ data: club }, { data: main }] = await Promise.all([
    supabaseAdmin.from("clubs").select("name, slug").eq("id", inv.club_id).maybeSingle(),
    supabaseAdmin.from("club_members").select("user_id, display_name").eq("id", inv.primary_member_id).maybeSingle(),
  ]);
  const { data: who } = main?.user_id
    ? await supabaseAdmin.from("profiles").select("full_name, username").eq("id", main.user_id).maybeSingle()
    : { data: null };
  const from = who?.full_name || who?.username || main?.display_name || "A member";

  return (
    <main className="min-h-screen px-4 pb-28 pt-28">
      <div className="mx-auto max-w-md rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-6 text-center">
        <Users className="mx-auto h-12 w-12 text-emerald-300" />
        <h1 className="mt-3 font-serif font-semibold text-2xl text-white">Join {club?.name ?? "the club"}?</h1>
        <p className="mt-2 text-ocean-300">
          {from} added you to their family plan. If you say yes, you join the club as part of their household. Their
          membership covers you, so there&apos;s nothing to pay.
        </p>
        {inv.status === "pending" ? (
          <AnswerInvite inviteId={inv.id as string} slug={club?.slug ?? slug} />
        ) : (
          <p className="mt-6 text-sm text-ocean-400">This invite has already been answered or cancelled.</p>
        )}
      </div>
    </main>
  );
}
