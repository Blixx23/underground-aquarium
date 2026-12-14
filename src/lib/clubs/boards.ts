import { supabaseAdmin } from "@/lib/supabase/admin";

/** A club's leaderboards with their rows, ready to show or edit. */

export type BoardEntry = {
  id: string;
  userId: string | null;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  typedName: string | null;
  score: number | null;
  scoreText: string | null;
  note: string | null;
  position: number;
};

export type Board = {
  id: string;
  title: string;
  description: string | null;
  scoreLabel: string | null;
  showOn: "home" | "about" | "members" | "hidden";
  sortBy: "score" | "manual";
  position: number;
  entries: BoardEntry[];
};

export async function loadBoards(clubId: string, showOn?: Board["showOn"][]): Promise<Board[]> {
  let q = supabaseAdmin
    .from("club_boards")
    .select("id, title, description, score_label, show_on, sort_by, position, created_at")
    .eq("club_id", clubId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (showOn) q = q.in("show_on", showOn);
  const { data: boards } = await q;
  if (!boards?.length) return [];

  const { data: rows } = await supabaseAdmin
    .from("club_board_entries")
    .select("id, board_id, user_id, name, score, score_text, note, position, created_at")
    .in("board_id", boards.map((b) => b.id as string))
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  const userIds = Array.from(new Set((rows ?? []).map((r) => r.user_id as string | null).filter(Boolean))) as string[];
  const { data: people } = userIds.length
    ? await supabaseAdmin.from("profiles").select("id, username, full_name, avatar_url").in("id", userIds)
    : { data: [] as { id: string; username: string | null; full_name: string | null; avatar_url: string | null }[] };
  const byId = new Map((people ?? []).map((p) => [p.id as string, p]));

  return boards.map((b) => {
    const entries: BoardEntry[] = (rows ?? [])
      .filter((r) => r.board_id === b.id)
      .map((r) => {
        const p = r.user_id ? byId.get(r.user_id as string) : undefined;
        return {
          id: r.id as string,
          userId: (r.user_id as string | null) ?? null,
          name: p?.full_name || p?.username || (r.name as string | null) || "Member",
          username: p?.username ?? null,
          avatarUrl: p?.avatar_url ?? null,
          typedName: (r.name as string | null) ?? null,
          score: r.score === null || r.score === undefined ? null : Number(r.score),
          scoreText: (r.score_text as string | null) ?? null,
          note: (r.note as string | null) ?? null,
          position: (r.position as number) ?? 0,
        };
      });
    // Score boards rank highest first; ties and blank scores keep the officers' order.
    if (b.sort_by === "score") {
      entries.sort((x, y) => (y.score ?? -Infinity) - (x.score ?? -Infinity) || x.position - y.position);
    }
    return {
      id: b.id as string,
      title: b.title as string,
      description: (b.description as string | null) ?? null,
      scoreLabel: (b.score_label as string | null) ?? null,
      showOn: b.show_on as Board["showOn"],
      sortBy: b.sort_by as Board["sortBy"],
      position: (b.position as number) ?? 0,
      entries,
    };
  });
}

/** 1,234 or 12.5, never a long decimal. */
export function formatScore(n: number | null): string {
  if (n === null) return "";
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
