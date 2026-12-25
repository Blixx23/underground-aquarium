"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Check, ExternalLink, Loader2, RotateCcw, Undo2 } from "lucide-react";

type Person = { username: string | null; name: string; joined: string | null } | null;
export type ClaimRow = {
  id: string;
  name: string;
  kind: "claim" | "new";
  role: string | null;
  status: "open" | "ok" | "undone";
  at: string;
  by: Person;
  owner: Person;
  slug: string | null;
  place: string;
  verified: boolean;
  takesCards: boolean;
  members: number;
  lastPost: string | null;
};

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });

function Name({ p }: { p: Person }) {
  if (!p) return <>nobody</>;
  return p.username ? (
    <Link href={`/u/${p.username}`} target="_blank" className="text-ocean-100 hover:text-white">
      {p.name}
    </Link>
  ) : (
    <>{p.name}</>
  );
}

export default function ClubClaims({ rows }: { rows: ClaimRow[] }) {
  const open = rows.filter((r) => r.status === "open");
  const live = rows.filter((r) => r.status === "ok");
  const undone = rows.filter((r) => r.status === "undone");
  return (
    <div className="space-y-10">
      <Group title={`New (${open.length})`} rows={open} empty="No new clubs to check." />
      <Group title={`On the site (${live.length})`} rows={live} empty="No clubs yet." />
      {undone.length > 0 && <Group title={`Undone (${undone.length})`} rows={undone} empty="" />}
    </div>
  );
}

function Group({ title, rows, empty }: { title: string; rows: ClaimRow[]; empty: string }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ocean-400">{title}</h2>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-ocean-800/60 py-10 text-center text-sm text-ocean-400">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <ClubClaimItem key={r.id} r={r} />
          ))}
        </ul>
      )}
    </section>
  );
}

const BTN = "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-medium transition-colors disabled:opacity-50";

/** One claim with its buttons. Also used on the club's contact page. */
export function ClubClaimItem({ r }: { r: ClaimRow }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [handOver, setHandOver] = useState(false);
  const [username, setUsername] = useState("");

  async function act(action: string, sure?: string) {
    if (sure && !window.confirm(sure)) return;
    setBusy(action);
    setError(null);
    try {
      const res = await fetch("/api/admin/clubs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, claimId: r.id, username }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error || "Couldn't save that.");
      setHandOver(false);
      setUsername("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <li className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        {r.slug && r.status !== "undone" ? (
          <Link href={`/c/${r.slug}`} target="_blank" className="inline-flex items-center gap-1.5 font-medium text-white hover:text-emerald-300">
            {r.name} <ExternalLink className="h-3.5 w-3.5 text-ocean-500" />
          </Link>
        ) : (
          <span className="font-medium text-white">{r.name}</span>
        )}
        {r.verified && <BadgeCheck className="h-4 w-4 text-emerald-300" aria-label="Verified" />}
        {r.kind === "new" && <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-xs text-sky-300">Wasn&apos;t on our list</span>}
        {r.takesCards && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">Takes cards</span>}
      </div>
      <p className="mt-1 text-sm text-ocean-300">
        <Name p={r.by} />
        {` ${r.kind === "new" ? "added" : "claimed"} it ${day(r.at)}${r.role ? ` as ${r.role}` : ""}.`}
        {r.by?.joined ? ` Member since ${day(r.by.joined)}.` : ""}
      </p>
      <p className="mt-0.5 text-xs text-ocean-400">
        {[r.place, `${r.members} ${r.members === 1 ? "member" : "members"}`, r.lastPost ? `last post ${day(r.lastPost)}` : "no posts yet"].filter(Boolean).join(" · ")}
        {r.status === "ok" && r.owner && r.owner.name !== r.by?.name ? (
          <>
            {" · run by "}
            <Name p={r.owner} />
          </>
        ) : null}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {r.status === "open" && (
          <button type="button" disabled={!!busy} onClick={() => act("ok")} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-500`}>
            {busy === "ok" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Looks right
          </button>
        )}
        {r.status !== "undone" && (
          <>
            <button
              type="button"
              disabled={!!busy}
              onClick={() =>
                act(
                  "undo",
                  `Close the ${r.name} page? ${r.takesCards ? "Its card payments and auctions stop too. " : ""}The person who set it up is told, and someone else can claim the club. You can put it back.`
                )
              }
              className={`${BTN} border border-coral-400/40 text-coral-300 hover:bg-coral-500/10`}
            >
              {busy === "undo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />} Undo
            </button>
            <button type="button" disabled={!!busy} onClick={() => setHandOver((v) => !v)} className={`${BTN} border border-white/10 text-ocean-300 hover:text-white`}>
              Change owner
            </button>
          </>
        )}
        {r.status === "undone" && (
          <button type="button" disabled={!!busy} onClick={() => act("restore")} className={`${BTN} border border-white/10 text-ocean-200 hover:text-white`}>
            {busy === "restore" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Put it back
          </button>
        )}
      </div>
      {handOver && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            act("set_owner", `Make ${username} the owner of ${r.name}? The current owner stays on as an admin.`);
          }}
        >
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Their username"
            aria-label="New owner's username"
            className="min-h-[40px] rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-sm text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none"
          />
          <button type="submit" disabled={!!busy || !username.trim()} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-500`}>
            {busy === "set_owner" && <Loader2 className="h-4 w-4 animate-spin" />} Make owner
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-sm text-coral-300">{error}</p>}
    </li>
  );
}
