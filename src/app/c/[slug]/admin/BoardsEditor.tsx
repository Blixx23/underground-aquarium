"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, Loader2, Plus, Trash2, UserCheck } from "lucide-react";
import type { Board, BoardEntry } from "@/lib/clubs/boards";

/**
 * Club HQ: the club's own leaderboards. Officers make boards for whatever program they
 * run and type in the names and scores. Nothing here is scored or judged by us.
 */

export type BoardMember = { userId: string; name: string };

const INPUT =
  "w-full rounded-lg border border-ocean-700/60 bg-ocean-950/60 px-2.5 py-1.5 text-sm text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";
const BTN = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-colors disabled:opacity-40";
const ICON_BTN = "rounded-lg p-1.5 text-ocean-400 hover:bg-ocean-800 hover:text-white disabled:opacity-30";

const SHOW_ON_LABEL: Record<Board["showOn"], string> = {
  home: "Home tab",
  about: "About tab",
  members: "Members tab (members only)",
  hidden: "Hidden (officers only)",
};

async function call(payload: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch("/api/clubs/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) return null;
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    return j.error || "Something went wrong. Try again.";
  } catch {
    return "Couldn't reach the site. Check your connection and try again.";
  }
}

export default function BoardsEditor({
  clubId,
  boards,
  members,
}: {
  clubId: string;
  boards: Board[];
  members: BoardMember[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    const problem = await call({ action: "create_board", clubId, title });
    setBusy(false);
    if (problem) return setError(problem);
    setTitle("");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ocean-400">
        Run your club&apos;s programs your way. Make a board for breeder points, plant points, fish of the month or
        anything else, type in the names and scores, and pick where it shows on your club page.
      </p>

      {boards.map((b, i) => (
        <BoardCard key={b.id} board={b} members={members} first={i === 0} last={i === boards.length - 1} />
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && create()}
          maxLength={80}
          placeholder="New board name, like Breeder points 2027"
          className={`${INPUT} max-w-sm flex-1`}
        />
        <button type="button" onClick={create} disabled={busy || !title.trim()} className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-500`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add board
        </button>
      </div>
      {error && <p className="text-sm text-coral-400">{error}</p>}
    </div>
  );
}

function BoardCard({
  board,
  members,
  first,
  last,
}: {
  board: Board;
  members: BoardMember[];
  first: boolean;
  last: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(board.entries.length === 0);
  const [form, setForm] = useState({
    title: board.title,
    description: board.description ?? "",
    scoreLabel: board.scoreLabel ?? "",
    showOn: board.showOn,
    sortBy: board.sortBy,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function run(key: string, payload: Record<string, unknown>) {
    setBusy(key);
    setError(null);
    setSaved(false);
    const problem = await call(payload);
    setBusy(null);
    if (problem) {
      setError(problem);
      return false;
    }
    router.refresh();
    return true;
  }

  return (
    <div className="rounded-xl border border-ocean-800/60 bg-ocean-950/30">
      <div className="flex items-center gap-2 px-3 py-2">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <ChevronDown className={`h-4 w-4 shrink-0 text-ocean-400 transition-transform ${open ? "" : "-rotate-90"}`} />
          <span className="truncate font-medium text-white">{board.title}</span>
          <span className="shrink-0 text-xs text-ocean-400">
            {board.entries.length} {board.entries.length === 1 ? "row" : "rows"} · {SHOW_ON_LABEL[board.showOn]}
          </span>
        </button>
        <button type="button" className={ICON_BTN} disabled={first || !!busy} title="Move up" onClick={() => run("up", { action: "move_board", boardId: board.id, dir: "up" })}>
          <ArrowUp className="h-4 w-4" />
        </button>
        <button type="button" className={ICON_BTN} disabled={last || !!busy} title="Move down" onClick={() => run("down", { action: "move_board", boardId: board.id, dir: "down" })}>
          <ArrowDown className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={`${ICON_BTN} hover:text-coral-400`}
          disabled={!!busy}
          title="Delete board"
          onClick={() => {
            if (window.confirm(`Delete "${board.title}" and all its rows? This can't be undone.`)) {
              run("delete", { action: "delete_board", boardId: board.id });
            }
          }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {open && (
        <div className="space-y-4 border-t border-ocean-800/60 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs text-ocean-400">
              Name
              <input className={INPUT} maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </label>
            <label className="text-xs text-ocean-400">
              Number column label
              <input className={INPUT} maxLength={30} placeholder="Points" value={form.scoreLabel} onChange={(e) => setForm({ ...form, scoreLabel: e.target.value })} />
            </label>
            <label className="text-xs text-ocean-400 sm:col-span-2">
              Short description (optional)
              <input className={INPUT} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
            <label className="text-xs text-ocean-400">
              Show it on
              <select className={INPUT} value={form.showOn} onChange={(e) => setForm({ ...form, showOn: e.target.value as Board["showOn"] })}>
                {(Object.keys(SHOW_ON_LABEL) as Board["showOn"][]).map((k) => (
                  <option key={k} value={k}>
                    {SHOW_ON_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-ocean-400">
              Order rows
              <select className={INPUT} value={form.sortBy} onChange={(e) => setForm({ ...form, sortBy: e.target.value as Board["sortBy"] })}>
                <option value="score">Highest number first</option>
                <option value="manual">The order I set</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!!busy || !form.title.trim()}
              onClick={async () => {
                if (await run("save", { action: "update_board", boardId: board.id, ...form })) setSaved(true);
              }}
              className={`${BTN} bg-ocean-700 text-white hover:bg-ocean-600`}
            >
              {busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />} Save board
            </button>
            {saved && <span className="text-sm text-emerald-300">Saved</span>}
          </div>

          <div className="space-y-2">
            {/* Same columns as the rows, with labels lined up with the text inside each box. */}
            <div className="hidden grid-cols-[1.4fr_0.7fr_1fr_1.4fr_auto] gap-2 text-xs text-ocean-500 sm:grid [&>span]:pl-2.5">
              <span>Member or name</span>
              <span>{form.scoreLabel || "Number"}</span>
              <span>Text score</span>
              <span>Note</span>
              <span className="w-24" />
            </div>
            {board.entries.map((e, i) => (
              <EntryRow
                key={e.id}
                entry={e}
                members={members}
                manual={board.sortBy === "manual"}
                first={i === 0}
                last={i === board.entries.length - 1}
                onError={setError}
              />
            ))}
            <EntryRow members={members} boardId={board.id} onError={setError} />
          </div>
          {error && <p className="text-sm text-coral-400">{error}</p>}
        </div>
      )}
    </div>
  );
}

function EntryRow({
  entry,
  boardId,
  members,
  manual,
  first,
  last,
  onError,
}: {
  entry?: BoardEntry;
  boardId?: string;
  members: BoardMember[];
  manual?: boolean;
  first?: boolean;
  last?: boolean;
  onError: (msg: string | null) => void;
}) {
  const router = useRouter();
  const blank = { userId: "", name: "", score: "", scoreText: "", note: "" };
  const start = entry
    ? {
        userId: entry.userId ?? "",
        name: entry.typedName ?? "",
        score: entry.score === null ? "" : String(entry.score),
        scoreText: entry.scoreText ?? "",
        note: entry.note ?? "",
      }
    : blank;
  const [f, setF] = useState(start);
  const listId = `members-${useId()}`;
  const [busy, setBusy] = useState<string | null>(null);
  const changed = JSON.stringify(f) !== JSON.stringify(start);

  async function run(key: string, payload: Record<string, unknown>) {
    setBusy(key);
    onError(null);
    const problem = await call(payload);
    setBusy(null);
    if (problem) {
      onError(problem);
      return false;
    }
    router.refresh();
    return true;
  }

  const values = {
    userId: f.userId || null,
    name: f.userId ? null : f.name,
    score: f.score,
    scoreText: f.scoreText,
    note: f.note,
  };

  return (
    <div className="grid gap-2 rounded-lg border-b border-ocean-800/40 pb-3 last:border-0 sm:grid-cols-[1.4fr_0.7fr_1fr_1.4fr_auto] sm:items-center sm:border-0 sm:pb-0">
      {/* One box: type any name, or pick a member from the suggestions to link their profile. */}
      <div className="relative">
        <input
          className={`${INPUT} ${f.userId ? "pr-8" : ""}`}
          list={listId}
          maxLength={80}
          placeholder="Member or name"
          aria-label="Member or name"
          value={f.userId ? members.find((m) => m.userId === f.userId)?.name ?? f.name : f.name}
          onChange={(e) => {
            const typed = e.target.value;
            const match = members.find((m) => m.name.toLowerCase() === typed.trim().toLowerCase());
            setF({ ...f, userId: match?.userId ?? "", name: match ? "" : typed });
          }}
        />
        {f.userId && (
          <UserCheck
            className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-300"
            aria-label="Linked to their profile"
          />
        )}
        <datalist id={listId}>
          {members.map((m) => (
            <option key={m.userId} value={m.name} />
          ))}
        </datalist>
      </div>
      <input className={INPUT} inputMode="decimal" placeholder="142" value={f.score} onChange={(e) => setF({ ...f, score: e.target.value })} aria-label="Number" />
      <input className={INPUT} maxLength={60} placeholder="Optional" value={f.scoreText} onChange={(e) => setF({ ...f, scoreText: e.target.value })} aria-label="Text score" />
      <input className={INPUT} maxLength={200} placeholder="Note (optional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} aria-label="Note" />
      <div className="flex items-center justify-end gap-0.5 sm:w-24">
        {entry ? (
          <>
            {manual && (
              <>
                <button type="button" className={ICON_BTN} disabled={first || !!busy} title="Move up" onClick={() => run("up", { action: "move_entry", entryId: entry.id, dir: "up" })}>
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" className={ICON_BTN} disabled={last || !!busy} title="Move down" onClick={() => run("down", { action: "move_entry", entryId: entry.id, dir: "down" })}>
                  <ArrowDown className="h-4 w-4" />
                </button>
              </>
            )}
            {changed ? (
              <button type="button" className={`${BTN} bg-emerald-600 px-2 text-white hover:bg-emerald-500`} disabled={!!busy} onClick={() => run("save", { action: "update_entry", entryId: entry.id, ...values })}>
                {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
              </button>
            ) : (
              <button type="button" className={`${ICON_BTN} hover:text-coral-400`} disabled={!!busy} title="Delete row" onClick={() => run("del", { action: "delete_entry", entryId: entry.id })}>
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            className={`${BTN} bg-ocean-700 px-2 text-white hover:bg-ocean-600`}
            disabled={!!busy || (!f.userId && !f.name.trim())}
            onClick={async () => {
              if (await run("add", { action: "add_entry", boardId, ...values })) setF(blank);
            }}
          >
            {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
          </button>
        )}
      </div>
    </div>
  );
}
