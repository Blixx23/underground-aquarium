"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, BellRing } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/**
 * Follow a shop: puts its updates in your notifications. A plain "Follow"
 * button, because a heart on a store didn't say what it did.
 */
export default function StoreFavoriteButton({
  storeId,
  initialFavorited,
  initialCount,
}: {
  storeId: string;
  initialFavorited: boolean;
  initialCount: number;
}) {
  const [supabase] = useState(() => createClient());
  const [favorited, setFavorited] = useState(initialFavorited);
  const [count, setCount] = useState(initialCount);
  const [userId, setUserId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needAuth, setNeedAuth] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, [supabase]);

  async function toggle() {
    if (busy) return;
    if (!userId) {
      setNeedAuth(true);
      return;
    }
    setBusy(true);
    const next = !favorited;
    setFavorited(next);
    setCount((c) => c + (next ? 1 : -1));
    try {
      if (next) {
        const { error } = await supabase
          .from("store_favorites")
          .insert({ user_id: userId, fish_store_id: storeId });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("store_favorites")
          .delete()
          .eq("user_id", userId)
          .eq("fish_store_id", storeId);
        if (error) throw error;
      }
    } catch {
      setFavorited(!next);
      setCount((c) => c + (next ? -1 : 1));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={favorited}
        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
          favorited
            ? "border border-white/15 bg-white/5 text-ocean-100 hover:bg-white/10"
            : "bg-emerald-500 text-ocean-950 hover:bg-emerald-400"
        }`}
      >
        {favorited ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        {favorited ? "Following" : "Follow"}
        {count > 0 && <span className={`text-xs ${favorited ? "text-ocean-400" : "text-ocean-950/70"}`}>{count}</span>}
      </button>
      {needAuth && (
        <span className="absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded-lg border border-white/10 bg-ocean-900 px-3 py-1.5 text-xs text-ocean-300 shadow-lg">
          <Link href="/login" className="text-emerald-400 hover:text-emerald-300">
            Sign in
          </Link>{" "}
          to follow
        </span>
      )}
    </span>
  );
}
