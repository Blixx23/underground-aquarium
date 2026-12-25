import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Call this first in EVERY page under /admin, before any data is read.
 *
 * The admin layout checks too, but Next.js renders a page alongside its layout, not after it. So a
 * page that leans on the layout still sends its data to someone the layout turned away: they see
 * "not found", with the data in the page source. Only a check inside the page stops that.
 * scripts/check-admin-sections.mjs fails the build if a page is missing it.
 */
export const requireAdmin = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) notFound();
  return user;
});
