import "server-only";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isTeenYear } from "./rules";

/** Whether this member is under 18. Unknown (no birth year yet, or the table isn't there) counts as no. */
export const isTeen = cache(async (userId: string | null | undefined): Promise<boolean> => {
  if (!userId) return false;
  try {
    const { data, error } = await supabaseAdmin.from("member_ages").select("birth_year").eq("user_id", userId).maybeSingle();
    if (error) return false;
    return isTeenYear((data?.birth_year as number | undefined) ?? null);
  } catch {
    return false;
  }
});
