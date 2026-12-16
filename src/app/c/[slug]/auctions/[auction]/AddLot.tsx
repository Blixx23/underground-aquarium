"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { prepareImage } from "@/lib/images/prepareImage";

/** A member lists something in the auction. Photos go to their own folder, like feed photos. */

const INPUT =
  "w-full min-h-[44px] rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";

type Sp = { id: string; common_name: string; scientific_name: string | null };

export default function AddLot({ auctionId }: { auctionId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [qty, setQty] = useState("1");
  const [start, setStart] = useState("5");
  const [desc, setDesc] = useState("");
  const [drafts, setDrafts] = useState<{ file: File; preview: string }[]>([]);
  const [spQuery, setSpQuery] = useState("");
  const [spResults, setSpResults] = useState<Sp[]>([]);
  const [species, setSpecies] = useState<Sp | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Species search, a moment after typing stops.
  useEffect(() => {
    if (species || spQuery.trim().length < 2) {
      setSpResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/auctions?species=${encodeURIComponent(spQuery.trim())}`);
      const j = await res.json().catch(() => ({ species: [] }));
      setSpResults(j.species ?? []);
    }, 250);
    return () => clearTimeout(t);
  }, [spQuery, species]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = Array.from(list)
      .slice(0, 6 - drafts.length)
      .map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setDrafts((d) => [...d, ...next]);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in first.");
      const urls: string[] = [];
      for (const d of drafts) {
        const file = await prepareImage(d.file);
        const path = `${user.id}/lot-${auctionId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: upErr } = await supabase.storage.from("feed-photos").upload(path, file);
        if (upErr) throw new Error(upErr.message);
        urls.push(supabase.storage.from("feed-photos").getPublicUrl(path).data.publicUrl);
      }
      const res = await fetch("/api/auctions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_lot",
          auctionId,
          title,
          quantity: Number(qty) || 1,
          startingBidCents: Math.round((Number(start.replace(/[$,\s]/g, "")) || 0) * 100),
          description: desc,
          photos: urls,
          speciesId: species?.id ?? null,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't add that lot.");
      drafts.forEach((d) => URL.revokeObjectURL(d.preview));
      setTitle("");
      setQty("1");
      setDesc("");
      setDrafts([]);
      setSpecies(null);
      setSpQuery("");
      setNotice(`Added as lot ${j.lotNumber}.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that lot.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/40 px-4 text-sm font-medium text-emerald-300 hover:bg-emerald-500/10"
      >
        <Plus className="h-4 w-4" /> Sell something in this auction
      </button>
    );
  }

  return (
    <form onSubmit={save} className="space-y-3 rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg text-white">Add a lot</h2>
        <button type="button" onClick={() => setOpen(false)} className="p-1 text-ocean-400 hover:text-white" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>
      <input className={INPUT} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="What is it? Like: 6 Endler's livebearers, young adults" required />

      <div className="relative">
        {species ? (
          <div className="flex min-h-[44px] items-center justify-between rounded-xl border border-emerald-500/40 px-3 text-sm text-emerald-200">
            <span>{species.common_name}</span>
            <button type="button" onClick={() => setSpecies(null)} className="text-ocean-400 hover:text-white" aria-label="Clear species">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <input className={INPUT} value={spQuery} onChange={(e) => setSpQuery(e.target.value)} placeholder="Species (optional), like apistogramma" />
        )}
        {spResults.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-ocean-700 bg-ocean-950 shadow-xl">
            {spResults.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSpecies(s);
                    setSpResults([]);
                  }}
                  className="block w-full px-3 py-2 text-left text-sm text-ocean-100 hover:bg-ocean-800"
                >
                  {s.common_name}
                  {s.scientific_name && <span className="ml-1 italic text-ocean-400">{s.scientific_name}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs text-ocean-400">
          How many
          <input className={INPUT} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label className="text-xs text-ocean-400">
          Starting bid ($)
          <input className={INPUT} inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
      </div>
      <p className="text-xs text-ocean-500">Tip: lots that start low get more bids. Most clubs start at $3 to $5.</p>
      <textarea
        className={`${INPUT} min-h-[88px] py-2`}
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        maxLength={2000}
        placeholder="Size, sex, how they were raised, water they're used to"
      />

      {drafts.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {drafts.map((d, i) => (
            <div key={d.preview} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={d.preview} alt="" className="aspect-square w-full rounded-lg object-cover" />
              <button
                type="button"
                onClick={() => setDrafts((all) => all.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                aria-label="Remove photo"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={drafts.length >= 6 || busy}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-ocean-300 hover:text-white disabled:opacity-40"
        >
          <ImagePlus className="h-4 w-4" /> Photos
        </button>
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-5 font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Add lot
        </button>
      </div>
      {error && <p className="text-sm text-coral-400">{error}</p>}
      {notice && <p className="text-sm text-emerald-300">{notice}</p>}
    </form>
  );
}
