import Link from "next/link";
import { Check, ImageOff, X } from "lucide-react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { headlineFor, type PhotoReview } from "@/lib/species/photoCheckTypes";

const PAGE = 50;

type Photo = {
  id: string;
  species_id: string;
  user_id: string;
  url: string;
  status: string;
  caption: string | null;
  reviewer_note: string | null;
  reviewed_at: string;
  reviewed_by: string | null;
};
type Notice = { user_id: string; body: string | null; link: string | null; created_at: string };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** The last photos used or turned down, with the notice each member got. */
export default async function DecidedPhotos({ only }: { only: "used" | "rejected" | null }) {
  const statuses = only === "used" ? ["approved", "retired"] : only === "rejected" ? ["rejected"] : ["approved", "retired", "rejected"];
  const { data, error } = await supabaseAdmin
    .from("species_photos")
    .select("id, species_id, user_id, url, status, caption, reviewer_note, reviewed_at, reviewed_by")
    .in("status", statuses)
    .not("reviewed_at", "is", null)
    .order("reviewed_at", { ascending: false })
    .limit(PAGE);
  if (error) return <p className="text-sm text-coral-300">Couldn&apos;t load the list. Refresh to try again.</p>;
  const photos = (data ?? []) as Photo[];
  if (photos.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-ocean-800/60 py-12 text-center text-sm text-ocean-400">
        Nothing here yet.
      </p>
    );
  }

  const oldest = new Date(new Date(photos[photos.length - 1].reviewed_at).getTime() - 60_000).toISOString();
  const people = [...new Set(photos.flatMap((p) => [p.user_id, p.reviewed_by]).filter((x): x is string => !!x))];
  const [{ data: species }, { data: profs }, { data: notices }, { data: checks }] = await Promise.all([
    supabaseAdmin.from("species").select("id, slug, common_name").in("id", [...new Set(photos.map((p) => p.species_id))]),
    supabaseAdmin.from("profiles").select("id, username, full_name").in("id", people),
    supabaseAdmin
      .from("notifications")
      .select("user_id, body, link, created_at")
      .eq("type", "species_photo")
      .in("user_id", [...new Set(photos.map((p) => p.user_id))])
      .gte("created_at", oldest)
      .limit(1000),
    supabaseAdmin.from("species_photo_checks").select("photo_id, review").in("photo_id", photos.map((p) => p.id)),
  ]);
  const sp = new Map((species ?? []).map((s) => [s.id as string, s as { slug: string; common_name: string }]));
  const who = new Map((profs ?? []).map((p) => [p.id as string, p as { username: string | null; full_name: string | null }]));
  const ai = new Map((checks ?? []).map((c) => [c.photo_id as string, c.review as PhotoReview | null]));

  // The database saves the decision and sends the notice in the same moment, so the times match.
  const noticeFor = (p: Photo) => {
    const link = `/species/${sp.get(p.species_id)?.slug}`;
    const at = new Date(p.reviewed_at).getTime();
    return ((notices ?? []) as Notice[])
      .filter((n) => n.user_id === p.user_id && n.link === link)
      .map((n) => ({ body: n.body, gap: Math.abs(new Date(n.created_at).getTime() - at) }))
      .filter((n) => n.gap < 5_000)
      .sort((a, b) => a.gap - b.gap)[0]?.body;
  };
  const nameOf = (id: string | null) => {
    const p = id ? who.get(id) : undefined;
    return p?.full_name || p?.username || null;
  };

  return (
    <>
      <ul className="space-y-4">
        {photos.map((p) => {
          const s = sp.get(p.species_id);
          const name = s?.common_name ?? "Unknown species";
          const used = p.status !== "rejected";
          const member = who.get(p.user_id);
          const message = noticeFor(p);
          const review = ai.get(p.id);
          const by = nameOf(p.reviewed_by);
          return (
            <li key={p.id} className="flex flex-col gap-4 rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4 sm:flex-row">
              {used ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={name} loading="lazy" className="h-28 w-full rounded-xl object-cover sm:w-36" />
                </a>
              ) : (
                <div className="flex h-28 w-full shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-ocean-800/60 text-xs text-ocean-400 sm:w-36">
                  <ImageOff className="h-5 w-5" /> Photo deleted
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      used ? "bg-emerald-500/15 text-emerald-300" : "bg-coral-500/15 text-coral-300"
                    }`}
                  >
                    {used ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                    {p.status === "retired" ? "Used, later replaced" : used ? "Used" : "Turned down"}
                  </span>
                  <Link href={`/species/${s?.slug ?? ""}`} target="_blank" className="font-medium text-white hover:text-emerald-300">
                    {name}
                  </Link>
                </div>
                <p className="mt-1 text-xs text-ocean-400">
                  {"From "}
                  {member?.username ? (
                    <Link href={`/u/${member.username}`} target="_blank" className="text-ocean-200 hover:text-white">
                      {nameOf(p.user_id)}
                    </Link>
                  ) : (
                    nameOf(p.user_id) ?? "a member"
                  )}
                  {` · ${when(p.reviewed_at)}${by ? ` · decided by ${by}` : ""}`}
                </p>
                {review && <p className="mt-2 text-xs text-ocean-300">{`AI said: ${headlineFor(review, name)}`}</p>}
                <div className="mt-2 rounded-xl border border-ocean-800/60 bg-ocean-950/40 p-3 text-sm text-ocean-200">
                  <p className="mb-1 text-xs font-semibold text-white">{message ? "Message they got" : "Message no longer on file"}</p>
                  {message ?? (p.reviewer_note ? `Your reason was: ${p.reviewer_note}` : "They may have cleared the notification.")}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {photos.length === PAGE && <p className="mt-4 text-center text-xs text-ocean-400">{`Showing the latest ${PAGE}.`}</p>}
    </>
  );
}
