import type { Metadata } from "next";
import Link from "next/link";
import { MessagesSquare, ChevronRight, MessageSquareDashed, PenLine } from "lucide-react";
import { supabasePublic } from "@/lib/supabase/public";
import ShopOwnersLoungeCard from "@/components/forum/ShopOwnersLoungeCard";
import TeenLoungeCard from "@/components/forum/TeenLoungeCard";
import ForumSearchBar from "@/components/forum/ForumSearchBar";
import { shareMeta } from "@/lib/seo/share";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Aquarium Forums: Ask Real Fish Keepers",
  description:
    "Ask real fish keepers. Aquarium discussions on beginner help, fish health, planted tanks, saltwater, breeding and gear.",
  alternates: { canonical: "/forums" },
  ...shareMeta({ path: "/forums", alt: "Underground Aquarium forums" }),
};

export default async function ForumsIndex() {
  const { data: categories } = await supabasePublic
    .from("forum_categories")
    .select("id, slug, name, description, sort_order")
    .eq("is_public", true)
    .order("sort_order", { ascending: true });

  // RLS hides hidden threads, so everything returned here is publicly visible.
  const { data: threads } = await supabasePublic
    .from("forum_threads")
    .select("id, category_id, title, slug, last_activity_at")
    .order("last_activity_at", { ascending: false });


  const cats = categories ?? [];
  const allThreads = threads ?? [];

  const byCat = new Map<string, typeof allThreads>();
  for (const t of allThreads) {
    const key = t.category_id as string;
    const arr = byCat.get(key) ?? [];
    arr.push(t);
    byCat.set(key, arr);
  }

  return (
    <main className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl text-white mb-1">Forums</h1>
            <p className="text-ocean-400">
              Ask questions, share builds, and talk shop with other aquarists.
            </p>
          </div>
          <Link
            href="/forums/new"
            className="inline-flex items-center gap-2 rounded-xl bg-ocean-500 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-ocean-400"
          >
            <PenLine className="h-4 w-4" />
            Ask the forums
          </Link>
        </div>

        {/* Shop owners and admins only; everyone else never sees it. */}
        <ShopOwnersLoungeCard />
        <TeenLoungeCard />

        <div className="mb-3">
          <ForumSearchBar />
        </div>

        <Link
          href="/forums/unanswered"
          className="mb-8 flex items-center justify-between gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-2.5 text-sm transition-colors hover:border-amber-400/50"
        >
          <span className="flex items-center gap-2 text-amber-100">
            <MessageSquareDashed className="h-4 w-4 text-amber-300" />
            Unanswered questions: help someone out
          </span>
          <span className="flex items-center gap-1 text-amber-300">
            <ChevronRight className="h-4 w-4" />
          </span>
        </Link>

        <div className="space-y-3">
          {cats.map((c) => {
            const ts = byCat.get(c.id as string) ?? [];
            const latest = ts[0];
            return (
              // The whole card opens the section; "Latest" opens that thread.
              <div
                key={c.id as string}
                className="relative block rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-5 hover:border-ocean-700 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <MessagesSquare className="w-5 h-5 text-ocean-300 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <Link
                        href={`/forums/${c.slug}`}
                        className="text-white font-medium after:absolute after:inset-0 after:rounded-2xl after:content-['']"
                      >
                        {c.name}
                      </Link>
                      {c.description && (
                        <p className="text-sm text-ocean-400">{c.description}</p>
                      )}
                      {latest && (
                        <p className="relative z-10 text-xs text-ocean-500 mt-1 truncate">
                          Latest:{" "}
                          <Link
                            href={`/forums/${c.slug}/${latest.slug}`}
                            className="text-ocean-300 hover:text-white hover:underline"
                          >
                            {latest.title}
                          </Link>
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-ocean-500">
                    <span className="text-xs whitespace-nowrap">
                      {ts.length} {ts.length === 1 ? "thread" : "threads"}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
