"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, X, Loader2, Star, ExternalLink, Sparkles } from "lucide-react";
import { headlineFor, type PhotoReview } from "@/lib/species/photoCheckTypes";

export type LivePhoto = { id: string; url: string; is_cover: boolean };

export type QueuePhoto = {
  id: string;
  url: string;
  width: number;
  height: number;
  caption: string | null;
  created_at: string;
  species_slug: string;
  species_name: string;
  scientific_name: string | null;
  username: string | null;
  full_name: string | null;
  /** Photos already on this species' page. */
  live: LivePhoto[];
  /** What the AI made of it, once it has looked. */
  ai: PhotoReview | null;
};

const MAX = 5;

// Matches the species_submission_thanks bubble rule (step69 SQL).
const THANKS_BUBBLES = 10;

// Each says what was wrong and what a new photo should fix. The notice around it
// already thanks them and tells them where to send another.
const REASONS: { label: string; text: string }[] = [
  {
    label: "Not sharp",
    text: "It isn't sharp enough. Please send one where the animal is in clear focus. Holding the phone steady and wiping the glass first helps a lot.",
  },
  {
    label: "Too dark or washed out",
    text: "The lighting makes it hard to see the colors. Please send one with the tank light on and the room lights off, without the flash.",
  },
  {
    label: "Too small in the frame",
    text: "The animal is too small in the frame. Please send one taken closer up, so it fills a good part of the photo and stays sharp.",
  },
  {
    label: "Not the main subject",
    text: "This species isn't the main subject of the photo. Please send a close, sharp one where it's the first thing you see, without other animals in front.",
  },
  {
    label: "Wrong species",
    text: "It doesn't look like this species. Please check which page fits your fish and send it there, or send one of this species here.",
  },
  {
    label: "Not their own photo",
    text: "We can only use photos you took of your own fish. Please send one from your own tank.",
  },
  {
    label: "Watermark, text or filter",
    text: "It has a watermark, text or a filter on it. Please send the original photo straight from your camera.",
  },
  {
    label: "Already have this angle",
    text: "We already have a similar shot of this angle. Please send one that shows something new, such as the other side, a female or a young one.",
  },
];

type Decision = {
  id: string;
  slug: string;
  approved: boolean;
  url: string;
  cover: boolean;
  retireId: string | null;
};

const TONE = {
  use: { box: "border-emerald-500/30 bg-emerald-500/10", text: "text-emerald-300" },
  look: { box: "border-amber-500/30 bg-amber-500/10", text: "text-amber-300" },
  reject: { box: "border-coral-400/40 bg-coral-500/10", text: "text-coral-300" },
} as const;

type AiState = { review: PhotoReview | null; busy: boolean; error: string | null };

/** Runs the AI check. If one is already going in the background, waits for that one. */
async function runCheck(id: string, force: boolean): Promise<PhotoReview> {
  for (let i = 0; i < 15; i++) {
    const res = await fetch("/api/admin/species-photos/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, force: force && i === 0 }),
    });
    const j = (await res.json().catch(() => ({}))) as { status?: string; review?: PhotoReview; error?: string };
    if (j.status === "done" && j.review) return j.review;
    if (j.status !== "checking") throw new Error(j.error || "The AI check didn't work.");
    await new Promise((r) => setTimeout(r, 6000));
  }
  throw new Error("The AI check is taking too long. Try again in a few minutes.");
}

/** What the AI thinks of the photo, above the buttons. */
function AiBox({ name, ai, onCheck }: { name: string; ai: AiState; onCheck: () => void }) {
  const r = ai.review;
  if (!r || ai.busy) {
    return (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ocean-800/60 bg-ocean-950/40 p-3 text-sm text-ocean-300">
        <span className="inline-flex items-center gap-2">
          {ai.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-ocean-400" />}
          {ai.busy ? "The AI is looking at this photo…" : ai.error ?? "The AI hasn't looked at this one yet."}
        </span>
        {!ai.busy && (
          <button type="button" onClick={onCheck} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/5">
            Check it now
          </button>
        )}
      </div>
    );
  }
  const tone = TONE[r.advice];
  return (
    <div className={`mb-3 rounded-xl border p-3 text-sm ${tone.box}`}>
      <p className={`flex items-start gap-2 font-semibold ${tone.text}`}>
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" /> {headlineFor(r, name)}
      </p>
      <p className="mt-1.5 text-ocean-200">{r.why}</p>
      <ul className="mt-2 space-y-1 text-xs text-ocean-300">
        <li>{`How sure: ${r.confidence}. Photo quality: ${r.quality}${r.quality_notes ? ` (${r.quality_notes.replace(/\.$/, "")})` : ""}.`}</li>
        {r.first_look && <li>{`Its guess before seeing the name: ${r.first_look}`}</li>}
        {r.lookalikes && <li>{`Easy to mix up with: ${r.lookalikes}`}</li>}
        {r.source_worry && <li className="text-amber-300">{`Check it's their own: ${r.source_worry}`}</li>}
      </ul>
      {ai.error && <p className="mt-2 text-xs text-coral-300">{ai.error}</p>}
      <button type="button" onClick={onCheck} className="mt-2 text-xs text-ocean-400 underline underline-offset-2 hover:text-white">
        Check again
      </button>
    </div>
  );
}

/** Use or reject member photos, one card each, oldest first. */
export default function PhotoQueue({ initial }: { initial: QueuePhoto[] }) {
  const [rows, setRows] = useState(initial);
  const [ai, setAi] = useState<Record<string, AiState>>(() =>
    Object.fromEntries(initial.map((r) => [r.id, { review: r.ai, busy: false, error: null }]))
  );
  const started = useRef(false);

  async function check(id: string, force: boolean) {
    setAi((cur) => ({ ...cur, [id]: { ...cur[id], busy: true, error: null } }));
    try {
      const review = await runCheck(id, force);
      setAi((cur) => ({ ...cur, [id]: { review, busy: false, error: null } }));
    } catch (e) {
      const error = e instanceof Error ? e.message : "The AI check didn't work.";
      setAi((cur) => ({ ...cur, [id]: { ...cur[id], busy: false, error } }));
    }
  }

  // Anything the background check missed gets checked now, a few at a time.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      for (const r of initial.filter((x) => !x.ai).slice(0, 5)) await check(r.id, false);
    })();
  }, [initial]);

  function done(d: Decision) {
    setRows((cur) =>
      cur
        .filter((r) => r.id !== d.id)
        .map((r) => {
          if (!d.approved || r.species_slug !== d.slug) return r;
          // Keep the other cards for this fish in step with what's now live.
          let live = r.live.filter((l) => l.id !== d.retireId);
          if (d.cover) live = live.map((l) => ({ ...l, is_cover: false }));
          live = [...live, { id: d.id, url: d.url, is_cover: d.cover }];
          return { ...r, live };
        })
    );
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-ocean-800/60 py-12 text-center text-sm text-ocean-400">
        Nothing waiting.
      </p>
    );
  }

  return (
    <ul className="space-y-5">
      {rows.map((r) => (
        <Item key={r.id} row={r} ai={ai[r.id]} onCheck={() => check(r.id, true)} onDone={done} />
      ))}
    </ul>
  );
}

function Item({
  row,
  ai,
  onCheck,
  onDone,
}: {
  row: QueuePhoto;
  ai: AiState;
  onCheck: () => void;
  onDone: (d: Decision) => void;
}) {
  const full = row.live.length >= MAX;
  const noCover = !row.live.some((l) => l.is_cover);

  const [cover, setCover] = useState(noCover);
  const [retireId, setRetireId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [thanks, setThanks] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const review = ai.review;
  const warned = review?.advice === "reject";
  const [error, setError] = useState<string | null>(null);

  async function decide(action: "approve" | "reject") {
    if (action === "approve" && full && !retireId) {
      setError("This fish already has 5 photos. Pick the one this replaces.");
      return;
    }
    // The AI thinks it's the wrong fish: one extra tap before it goes live.
    if (action === "approve" && warned && !sure) {
      setSure(true);
      return;
    }
    if (action === "reject" && !note.trim()) {
      setError("Pick or write a reason. The member sees it.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/species-photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: row.id,
          action,
          cover: action === "approve" ? cover : false,
          retireId: action === "approve" && full ? retireId : null,
          note: action === "reject" ? note.trim() : null,
        thanks: action === "reject" ? thanks : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Couldn't save that.");
      const retiredWasCover = !!row.live.find((l) => l.id === retireId)?.is_cover;
      onDone({
        id: row.id,
        slug: row.species_slug,
        approved: action === "approve",
        url: row.url,
        cover: cover || noCover || (full && retiredWasCover),
        retireId: full ? retireId : null,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that.");
      setBusy(false);
    }
  }

  const who = row.full_name || row.username || "A member";
  const long = Math.max(row.width, row.height);

  return (
    <li className="overflow-hidden rounded-2xl border border-ocean-800/60 bg-ocean-900/40">
      <a href={row.url} target="_blank" rel="noopener noreferrer" className="block bg-ocean-950/70">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={row.url} alt={row.species_name} className="max-h-[460px] w-full object-contain" />
      </a>

      <div className="p-4">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              href={`/species/${row.species_slug}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 font-medium text-white hover:text-emerald-300"
            >
              {row.species_name} <ExternalLink className="h-3.5 w-3.5 text-ocean-500" />
            </Link>
            {row.scientific_name && <p className="text-sm italic text-ocean-400">{row.scientific_name}</p>}
            <p className="mt-1 text-xs text-ocean-500">
              From{" "}
              {row.username ? (
                <Link href={`/u/${row.username}`} target="_blank" className="text-ocean-300 hover:text-white">
                  {who}
                </Link>
              ) : (
                who
              )}{" "}
              · {new Date(row.created_at).toLocaleDateString()} ·{" "}
              <span className={long >= 2000 ? "text-emerald-400" : "text-ocean-400"}>
                {row.width} × {row.height}
              </span>
            </p>
            {row.caption && <p className="mt-1 text-sm text-ocean-300">&ldquo;{row.caption}&rdquo;</p>}
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              full ? "bg-amber-500/15 text-amber-300" : "bg-ocean-800/70 text-ocean-300"
            }`}
          >
            {row.live.length} of {MAX} live
          </span>
        </div>

        <AiBox name={row.species_name} ai={ai} onCheck={onCheck} />

        {row.live.length > 0 && (
          <div className="mb-3">
            <p className="mb-1.5 text-xs text-ocean-400">
              {full ? "Already live. Tap the one this replaces:" : "Already live on the page:"}
            </p>
            <div className="flex flex-wrap gap-2">
              {row.live.map((l) => {
                const picked = retireId === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    disabled={!full || busy}
                    onClick={() => setRetireId(picked ? null : l.id)}
                    className={`relative h-16 w-20 overflow-hidden rounded-lg border ${
                      picked ? "border-coral-400 ring-2 ring-coral-400/60" : "border-white/10"
                    } ${full ? "cursor-pointer" : "cursor-default"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={l.url} alt="" className={`h-full w-full object-cover ${picked ? "opacity-40" : ""}`} />
                    {l.is_cover && (
                      <span className="absolute left-1 top-1 rounded bg-black/70 p-0.5">
                        <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                      </span>
                    )}
                    {picked && (
                      <span className="absolute inset-0 grid place-items-center text-[11px] font-semibold text-coral-200">
                        Replace
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!rejecting && (
          <label className="mb-3 flex items-center gap-2 text-sm text-ocean-300">
            <input
              type="checkbox"
              checked={cover || noCover}
              disabled={noCover || busy}
              onChange={(e) => setCover(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            {noCover ? "Will be the cover photo (first one for this fish)" : "Make this the cover photo"}
          </label>
        )}

        {rejecting && (
          <div className="mb-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {(review?.member_reason ? [{ label: "AI's suggestion", text: review.member_reason }, ...REASONS] : REASONS).map((r) => (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => setNote(r.text)}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    note === r.text
                      ? "border-coral-400/60 bg-coral-500/15 text-coral-200"
                      : "border-white/10 text-ocean-300 hover:text-white"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              rows={3}
              placeholder="What was wrong, and what a new photo should fix"
              className="w-full rounded-lg border border-ocean-800/60 bg-ocean-900/60 px-3 py-2 text-sm text-white placeholder-ocean-600 focus:border-ocean-500 focus:outline-none"
            />
            <p className="mt-2 rounded-lg border border-ocean-800/60 bg-ocean-950/40 p-2.5 text-xs text-ocean-300">
              <span className="font-semibold text-white">They&apos;ll see: </span>
              {`Thank you for sending in your ${row.species_name} photo! We couldn't use this one. ${note.trim() || "…"} We only use high quality photos, so our members always get the best content we can give them. Tap here to send a new one.${thanks ? ` Here's +${THANKS_BUBBLES} bubbles for helping build the library.` : ""}`}
            </p>
            <label className="mt-2 flex items-center gap-2 text-xs text-ocean-300">
              <input
                type="checkbox"
                checked={thanks}
                onChange={(e) => setThanks(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              Thank them with {THANKS_BUBBLES} bubbles (untick for spam)
            </label>
          </div>
        )}

        {error && <p className="mb-3 text-sm text-coral-300">{error}</p>}
        {sure && !rejecting && (
          <p className="mb-3 text-sm text-amber-300">
            The AI doesn&apos;t think this is the right photo for this page. If you&apos;re sure it is, tap Use it anyway.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {!rejecting ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => decide("approve")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-ocean-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {sure ? "Use it anyway" : full ? "Use it (replace selected)" : "Use it"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  if (!note && review?.member_reason) setNote(review.member_reason);
                  setRejecting(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-4 py-2 text-sm text-ocean-300 hover:text-white disabled:opacity-50"
              >
                <X className="h-4 w-4" /> Reject
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => decide("reject")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-coral-400/40 bg-coral-500/15 px-4 py-2 text-sm font-semibold text-coral-200 hover:bg-coral-500/25 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} Reject with this reason
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setRejecting(false);
                }}
                className="rounded-lg px-4 py-2 text-sm text-ocean-400 hover:text-white disabled:opacity-50"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
