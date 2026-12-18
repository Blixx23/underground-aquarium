"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CLUB_DIRECTORY_PUBLIC, CLUBS_NEAR_ME_PATH } from "@/lib/clubs/flags";

/**
 * Fish Stores | Clubs: one lookup, two kinds of places. Sits on top of both pages.
 * Works it out in the browser so the shop pages stay cached for signed-out visitors.
 * While the club build is hidden, only admins see it.
 */
export default function NearMeSwitch({ current }: { current: "stores" | "clubs" }) {
  const [show, setShow] = useState(CLUB_DIRECTORY_PUBLIC);

  useEffect(() => {
    if (CLUB_DIRECTORY_PUBLIC) return;
    const supabase = createClient();
    let live = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle();
      if (live && me?.is_admin) setShow(true);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!show) return null;
  const tab = (key: "stores" | "clubs", href: string, label: string, Icon: typeof MapPin) => (
    <Link
      href={href}
      aria-current={current === key ? "page" : undefined}
      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium transition-colors ${
        current === key ? "bg-emerald-600 text-white" : "text-ocean-300 hover:text-white"
      }`}
    >
      <Icon className="h-4 w-4" /> {label}
    </Link>
  );
  return (
    // Two equal columns, so both halves match even though the labels differ in length.
    <div className="mb-5 grid w-full grid-cols-2 gap-1 rounded-xl border border-ocean-800/60 bg-ocean-900/40 p-1 sm:w-fit">
      {tab("stores", "/stores?near=1", "Fish Stores", MapPin)}
      {tab("clubs", CLUBS_NEAR_ME_PATH, "Clubs", Users)}
    </div>
  );
}
