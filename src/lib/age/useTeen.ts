"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isTeenYear } from "./rules";

/** Client side: true when the signed-in member is under 18. False while loading or unknown. */
export function useIsTeen(): boolean {
  const [teen, setTeen] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    let live = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: row, error } = await supabase
        .from("member_ages")
        .select("birth_year")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (live && !error) setTeen(isTeenYear((row?.birth_year as number | undefined) ?? null));
    });
    return () => {
      live = false;
    };
  }, []);
  return teen;
}
