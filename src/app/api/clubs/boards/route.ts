import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getClubViewer, readFeatures } from "@/lib/clubs/site";

/**
 * Club leaderboards, edited by officers in Club HQ. We don't score anything: officers
 * type in names and scores from whatever program their club runs.
 *
 * Body: { action, ... }
 *   create_board { clubId, title }
 *   update_board { boardId, title, description, scoreLabel, showOn, sortBy }
 *   delete_board { boardId }
 *   move_board   { boardId, dir: "up" | "down" }
 *   add_entry    { boardId, userId?, name?, score?, scoreText?, note? }
 *   update_entry { entryId, userId?, name?, score?, scoreText?, note? }
 *   delete_entry { entryId }
 *   move_entry   { entryId, dir: "up" | "down" }
 */

const MAX_BOARDS = 12;
const MAX_ENTRIES = 100;
const SHOW_ON = ["home", "about", "members", "hidden"];

type Body = {
  action?: string;
  clubId?: string;
  boardId?: string;
  entryId?: string;
  title?: string;
  description?: string | null;
  scoreLabel?: string | null;
  showOn?: string;
  sortBy?: string;
  userId?: string | null;
  name?: string | null;
  score?: number | string | null;
  scoreText?: string | null;
  note?: string | null;
  dir?: string;
};

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const clean = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s ? s : null;
};
function cleanScore(v: unknown): number | null | "bad" {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : "bad";
}

/** Swap an item with its neighbour, after renumbering the list so positions are clean. */
async function move(table: "club_boards" | "club_board_entries", scopeCol: string, scopeId: string, id: string, dir: string) {
  const { data } = await supabaseAdmin
    .from(table)
    .select("id, position, created_at")
    .eq(scopeCol, scopeId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  const ids = (data ?? []).map((r) => r.id as string);
  const i = ids.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return null;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  for (let k = 0; k < ids.length; k++) {
    const { error } = await supabaseAdmin.from(table).update({ position: k }).eq("id", ids.at(k)!);
    if (error) return error.message;
  }
  return null;
}

export async function POST(req: Request) {
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return err("Invalid request.");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Sign in first.", 401);

  const action = b.action ?? "";

  // Work out which club this is about.
  let clubId: string | null = null;
  let boardId: string | null = null;
  if (action === "create_board") {
    clubId = b.clubId ?? null;
  } else if (["update_entry", "delete_entry", "move_entry"].includes(action)) {
    const { data } = await supabaseAdmin
      .from("club_board_entries")
      .select("club_id, board_id")
      .eq("id", b.entryId ?? "")
      .maybeSingle();
    if (!data) return err("That row is gone.", 404);
    clubId = data.club_id;
    boardId = data.board_id;
  } else {
    const { data } = await supabaseAdmin.from("club_boards").select("club_id").eq("id", b.boardId ?? "").maybeSingle();
    if (!data) return err("That board is gone.", 404);
    clubId = data.club_id;
    boardId = b.boardId ?? null;
  }
  if (!clubId) return err("Club not found.", 404);

  const { data: club } = await supabaseAdmin.from("clubs").select("id, features").eq("id", clubId).maybeSingle();
  if (!club) return err("Club not found.", 404);
  if (!readFeatures(club.features).beta) return err("Leaderboards aren't on for this club yet.", 403);
  const viewer = await getClubViewer(club.id, user.id);
  if (!viewer.isOfficer) return err("Only officers can change leaderboards.", 403);

  // A linked member must belong to this club.
  async function checkMember(uid: string | null | undefined): Promise<string | null | "bad"> {
    if (!uid) return null;
    const { data } = await supabaseAdmin
      .from("club_members")
      .select("user_id")
      .eq("club_id", club!.id)
      .eq("user_id", uid)
      .maybeSingle();
    return data ? uid : "bad";
  }

  const now = new Date().toISOString();

  switch (action) {
    case "create_board": {
      const title = clean(b.title, 80);
      if (!title) return err("Give the board a name.");
      const { count } = await supabaseAdmin
        .from("club_boards")
        .select("id", { count: "exact", head: true })
        .eq("club_id", club.id);
      if ((count ?? 0) >= MAX_BOARDS) return err(`A club can have up to ${MAX_BOARDS} boards.`);
      const { data, error } = await supabaseAdmin
        .from("club_boards")
        .insert({ club_id: club.id, title, position: count ?? 0, created_by: user.id, score_label: "Points" })
        .select("id")
        .single();
      if (error || !data) return err(error?.message ?? "Couldn't make that board.", 500);
      return NextResponse.json({ ok: true, id: data.id });
    }

    case "update_board": {
      const title = clean(b.title, 80);
      if (!title) return err("Give the board a name.");
      const showOn = SHOW_ON.includes(b.showOn ?? "") ? b.showOn : "home";
      const sortBy = b.sortBy === "manual" ? "manual" : "score";
      const { error } = await supabaseAdmin
        .from("club_boards")
        .update({
          title,
          description: clean(b.description, 500),
          score_label: clean(b.scoreLabel, 30),
          show_on: showOn,
          sort_by: sortBy,
          updated_at: now,
        })
        .eq("id", boardId!);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "delete_board": {
      const { error } = await supabaseAdmin.from("club_boards").delete().eq("id", boardId!);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "move_board": {
      const problem = await move("club_boards", "club_id", club.id, boardId!, b.dir ?? "");
      if (problem) return err(problem, 500);
      return NextResponse.json({ ok: true });
    }

    case "add_entry":
    case "update_entry": {
      const linked = await checkMember(b.userId);
      if (linked === "bad") return err("That person isn't in this club.");
      const name = clean(b.name, 80);
      if (!linked && !name) return err("Pick a member or type a name.");
      const score = cleanScore(b.score);
      if (score === "bad") return err("The number column only takes numbers. Put words in the text score.");
      const row = {
        user_id: linked,
        name: linked ? null : name,
        score,
        score_text: clean(b.scoreText, 60),
        note: clean(b.note, 200),
        updated_at: now,
      };
      if (action === "add_entry") {
        const { count } = await supabaseAdmin
          .from("club_board_entries")
          .select("id", { count: "exact", head: true })
          .eq("board_id", boardId!);
        if ((count ?? 0) >= MAX_ENTRIES) return err(`A board can have up to ${MAX_ENTRIES} rows.`);
        const { error } = await supabaseAdmin
          .from("club_board_entries")
          .insert({ ...row, board_id: boardId!, club_id: club.id, position: count ?? 0 });
        if (error) return err(error.message, 500);
      } else {
        const { error } = await supabaseAdmin.from("club_board_entries").update(row).eq("id", b.entryId!);
        if (error) return err(error.message, 500);
      }
      return NextResponse.json({ ok: true });
    }

    case "delete_entry": {
      const { error } = await supabaseAdmin.from("club_board_entries").delete().eq("id", b.entryId!);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "move_entry": {
      const problem = await move("club_board_entries", "board_id", boardId!, b.entryId!, b.dir ?? "");
      if (problem) return err(problem, 500);
      return NextResponse.json({ ok: true });
    }

    default:
      return err("Unknown action.");
  }
}
