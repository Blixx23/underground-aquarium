import { Suspense } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { queueStatus } from "@/lib/admin/pending";
import EventsWaiting from "@/app/admin/events/Waiting";
import SpeciesWaiting from "@/app/admin/species/Waiting";
import PhotosWaiting from "@/app/admin/species-photos/Waiting";
import VideosWaiting from "@/app/admin/species-videos/Waiting";
import GlossaryWaiting from "@/app/admin/glossary/Waiting";
import ReportsWaiting from "@/app/admin/reports/Waiting";
import TankReportsWaiting from "@/app/admin/tank-reports/Waiting";
import ReviewsWaiting from "@/app/admin/reviews/Waiting";

/**
 * Several queues on one page, showing only the ones with something in them. Each part is the same
 * list its own screen uses, so a decision here and there does exactly the same thing. `queue` is
 * the queue's label in lib/admin/sections.ts, which is where the counts come from.
 */
const PARTS = {
  events: { queue: "Events to approve", title: "Events", hint: "Approve puts it on the events page. The member hears either way.", href: null, List: EventsWaiting },
  species: { queue: "Suggested species", title: "Species requests", hint: "Read the green box, then add it or say no.", href: null, List: SpeciesWaiting },
  photos: { queue: "Species photos", title: "Species photos", hint: "Sharp, well lit and the right fish only. Members earn 50 bubbles.", href: "/admin/species-photos?view=decided", List: PhotosWaiting },
  videos: { queue: "Breeding videos", title: "Breeding videos", hint: "Clear, steady and the right fish only. Members earn 75 bubbles.", href: null, List: VideosWaiting },
  glossary: { queue: "Glossary terms", title: "Glossary terms", hint: "Tidy the wording if it needs it, then add it.", href: null, List: GlossaryWaiting },
  reports: { queue: "Flagged posts and members", title: "Posts, ads and members", hint: null, href: null, List: ReportsWaiting },
  tanks: { queue: "Flagged tanks", title: "Tanks", hint: null, href: null, List: TankReportsWaiting },
  reviews: { queue: "Reported reviews", title: "Reviews", hint: null, href: "/admin/reviews", List: ReviewsWaiting },
} as const;

export default async function ReviewList({ keys, empty }: { keys: (keyof typeof PARTS)[]; empty: string }) {
  const counts = new Map((await queueStatus(false)).map((q) => [q.label, q.count]));
  const waiting = keys.map((k) => ({ key: k, ...PARTS[k], n: counts.get(PARTS[k].queue) ?? 0 })).filter((p) => p.n > 0);

  if (!waiting.length)
    return (
      <p className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-8 text-slate-700 shadow-sm">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" /> {empty}
      </p>
    );
  return (
    <div>
      {waiting.length > 1 && (
        <p className="mb-6 flex flex-wrap gap-2 text-sm">
          {waiting.map((p) => (
            <a key={p.key} href={`#${p.key}`} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50">
              {p.title} <span className="tabular-nums text-slate-500">{p.n}</span>
            </a>
          ))}
        </p>
      )}
      <div className="space-y-10">
        {waiting.map(({ key, title, hint, href, n, List }) => (
          <section key={key} id={key} className="scroll-mt-28 lg:scroll-mt-6">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="text-lg font-semibold">
                {title} <span className="font-normal text-slate-600">· {n}</span>
              </h2>
              {href && <Link href={href} className="text-sm text-sky-800 hover:underline">{key === "photos" ? "Past decisions" : "All reviews"}</Link>}
              {hint && <p className="w-full text-sm text-slate-600">{hint}</p>}
            </div>
            <Suspense fallback={<p className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600">Loading...</p>}>
              <List />
            </Suspense>
          </section>
        ))}
      </div>
    </div>
  );
}
