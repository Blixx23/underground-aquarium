import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AdminNav from "@/components/admin/AdminNav";
import SectionTabs from "@/components/admin/SectionTabs";
import { adminPending, queueStatus } from "@/lib/admin/pending";

export const dynamic = "force-dynamic";

/**
 * One gate and one frame for every /admin page. The pages keep their own
 * content; this takes over the outer spacing so they all line up with the
 * menu. The .adm class turns the site's dark classes light (globals.css).
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (!me?.is_admin) notFound();

  const [pending, queues] = await Promise.all([adminPending(), queueStatus(false)]);
  const byQueue: Record<string, number> = {};
  for (const q of queues) byQueue[q.label] = q.count;

  return (
    <div className="adm adm-shell -mt-[env(safe-area-inset-top)] min-h-screen bg-slate-50 text-[15px] leading-normal text-slate-900 lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <AdminNav pending={pending} />
      <div className="mx-auto w-full min-w-0 max-w-[84rem] px-4 pb-20 pt-3 sm:px-6 lg:px-8 lg:pt-5 [&_main]:min-h-0 [&_main]:p-0 [&_main>div]:mx-0 [&_main>div]:max-w-none">
        <SectionTabs pending={byQueue} />
        {children}
      </div>
    </div>
  );
}
