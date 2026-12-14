import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { limit } from "@/lib/rateLimit";
import {
  MAX_PINNED,
  canSeeClubSite,
  getClubViewer,
  readFeatures,
} from "@/lib/clubs/site";

/**
 * Everything the club feed does, in one place. The tables have no public policies, so
 * every change comes through here and is checked against the person's club role.
 *
 * Body: { action, ... }
 *   create         { clubId, body, photos, visibility }
 *   like / unlike  { postId }
 *   comment        { postId, body }
 *   pin / unpin / approve / hide / delete   { postId }   (delete: author or officer)
 *   delete_comment { commentId }                          (author or officer)
 */

const MAX_BODY = 5000;
const MAX_COMMENT = 2000;
const MAX_PHOTOS = 6;

type Body = {
  action?: string;
  clubId?: string;
  postId?: string;
  commentId?: string;
  body?: string;
  photos?: unknown;
  visibility?: string;
};

const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

/**
 * Bell notifications (the email job then sends them at each member's chosen pace, or not
 * at all, under "Your clubs" in their settings). Never blocks the post if it fails.
 */
async function notifyClubOfPost(clubId: string, postId: string, authorId: string | null) {
  try {
    const [{ data: club }, { data: members }, { data: author }] = await Promise.all([
      supabaseAdmin.from("clubs").select("name, slug").eq("id", clubId).maybeSingle(),
      supabaseAdmin.from("club_members").select("user_id").eq("club_id", clubId).eq("status", "active"),
      authorId
        ? supabaseAdmin.from("profiles").select("full_name, username").eq("id", authorId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    if (!club) return;
    const { data: post } = await supabaseAdmin.from("club_posts").select("body").eq("id", postId).maybeSingle();
    const who = author?.full_name || author?.username || "Someone";
    const text = ((post?.body as string | undefined) ?? "").trim();
    const ids = Array.from(new Set((members ?? []).map((m) => m.user_id as string).filter((id) => id && id !== authorId)));
    const rows = ids.map((uid) => ({
      user_id: uid,
      type: "club_post",
      title: `${who} posted in ${club.name}`,
      body: text ? (text.length > 120 ? `${text.slice(0, 117)}...` : text) : "Shared photos with the club.",
      link: `/c/${club.slug}`,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      await supabaseAdmin.from("notifications").insert(rows.slice(i, i + 500));
    }
  } catch (e) {
    console.error("[club post notify]", e);
  }
}

async function notifyPostAuthorOfComment(postId: string, commenterId: string, comment: string) {
  try {
    const { data: post } = await supabaseAdmin
      .from("club_posts")
      .select("author_id, club_id")
      .eq("id", postId)
      .maybeSingle();
    if (!post?.author_id || post.author_id === commenterId) return;
    const [{ data: club }, { data: who }] = await Promise.all([
      supabaseAdmin.from("clubs").select("name, slug").eq("id", post.club_id).maybeSingle(),
      supabaseAdmin.from("profiles").select("full_name, username").eq("id", commenterId).maybeSingle(),
    ]);
    if (!club) return;
    await supabaseAdmin.from("notifications").insert({
      user_id: post.author_id,
      type: "club_post_comment",
      title: `${who?.full_name || who?.username || "Someone"} commented on your post in ${club.name}`,
      body: comment.length > 120 ? `${comment.slice(0, 117)}...` : comment,
      link: `/c/${club.slug}`,
    });
  } catch (e) {
    console.error("[club comment notify]", e);
  }
}

/** Photos must be our own uploads (feed-photos bucket), never outside links. */
function ownPhotoUrls(raw: unknown): string[] | null {
  if (raw == null) return [];
  if (!Array.isArray(raw)) return null;
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/feed-photos/`;
  const urls = raw.filter((u): u is string => typeof u === "string");
  if (urls.length !== raw.length || urls.length > MAX_PHOTOS) return null;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || urls.some((u) => !u.startsWith(base))) return null;
  return urls;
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

  // Find the club this is about.
  let clubId: string | null = null;
  let post: {
    id: string;
    club_id: string;
    author_id: string | null;
    status: string;
    visibility: string;
    pinned_at: string | null;
  } | null = null;
  let comment: { id: string; club_id: string; author_id: string | null } | null = null;

  if (action === "create") {
    clubId = b.clubId ?? null;
  } else if (action === "delete_comment") {
    const { data } = await supabaseAdmin
      .from("club_post_comments")
      .select("id, club_id, author_id")
      .eq("id", b.commentId ?? "")
      .maybeSingle();
    if (!data) return err("That comment is gone.", 404);
    comment = data;
    clubId = data.club_id;
  } else {
    const { data } = await supabaseAdmin
      .from("club_posts")
      .select("id, club_id, author_id, status, visibility, pinned_at")
      .eq("id", b.postId ?? "")
      .maybeSingle();
    if (!data) return err("That post is gone.", 404);
    post = data;
    clubId = data.club_id;
  }
  if (!clubId) return err("Club not found.", 404);

  const { data: club } = await supabaseAdmin
    .from("clubs")
    .select("id, features")
    .eq("id", clubId)
    .maybeSingle();
  if (!club) return err("Club not found.", 404);
  const features = readFeatures(club.features);
  const viewer = await getClubViewer(club.id, user.id);
  if (!canSeeClubSite(features, viewer)) return err("Not found.", 404);

  // Members (or officers) can read the post they're acting on.
  const canReadPost = (p: NonNullable<typeof post>) =>
    viewer.isOfficer ||
    (p.status === "published" && (p.visibility === "public" || viewer.isMember)) ||
    p.author_id === user.id;
  if (post && !canReadPost(post)) return err("That post is gone.", 404);

  switch (action) {
    case "create": {
      if (!viewer.isMember && !viewer.isOfficer) return err("Join the club to post.", 403);
      if (features.officers_post_only && !viewer.isOfficer) {
        return err("Only officers can start posts in this club.", 403);
      }
      const limited = await limit("forumPost", req, user.id);
      if (limited) return limited;

      const text = (b.body ?? "").trim();
      const photos = ownPhotoUrls(b.photos);
      if (photos === null) return err("Those photos didn't upload right. Try adding them again.");
      if (!text && photos.length === 0) return err("Write something or add a photo.");
      if (text.length > MAX_BODY) return err(`Posts can be up to ${MAX_BODY} characters.`);
      const visibility = b.visibility === "members" ? "members" : "public";
      const status = features.post_approval && !viewer.isOfficer ? "pending" : "published";

      const { data, error } = await supabaseAdmin
        .from("club_posts")
        .insert({ club_id: club.id, author_id: user.id, body: text, photos, visibility, status })
        .select("id, status")
        .single();
      if (error || !data) return err(error?.message ?? "Couldn't post that.", 500);
      if (data.status === "published") await notifyClubOfPost(club.id, data.id, user.id);
      return NextResponse.json({ ok: true, id: data.id, status: data.status });
    }

    case "like":
    case "unlike": {
      if (!viewer.isMember && !viewer.isOfficer) return err("Join the club to like posts.", 403);
      if (post!.status !== "published") return err("You can like this once it's posted.");
      const q =
        action === "like"
          ? supabaseAdmin
              .from("club_post_likes")
              .upsert({ post_id: post!.id, user_id: user.id }, { onConflict: "post_id,user_id", ignoreDuplicates: true })
          : supabaseAdmin.from("club_post_likes").delete().eq("post_id", post!.id).eq("user_id", user.id);
      const { error } = await q;
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "comment": {
      if (!viewer.isMember && !viewer.isOfficer) return err("Join the club to comment.", 403);
      if (post!.status !== "published") return err("You can comment once it's posted.");
      const limited = await limit("forumPost", req, user.id);
      if (limited) return limited;
      const text = (b.body ?? "").trim();
      if (!text) return err("Write a comment first.");
      if (text.length > MAX_COMMENT) return err(`Comments can be up to ${MAX_COMMENT} characters.`);
      const { error } = await supabaseAdmin
        .from("club_post_comments")
        .insert({ post_id: post!.id, club_id: club.id, author_id: user.id, body: text });
      if (error) return err(error.message, 500);
      await notifyPostAuthorOfComment(post!.id, user.id, text);
      return NextResponse.json({ ok: true });
    }

    case "pin": {
      if (!viewer.isOfficer) return err("Only officers can pin posts.", 403);
      if (post!.status !== "published") return err("Approve it before pinning.");
      const { count } = await supabaseAdmin
        .from("club_posts")
        .select("id", { count: "exact", head: true })
        .eq("club_id", club.id)
        .not("pinned_at", "is", null);
      if ((count ?? 0) >= MAX_PINNED) return err(`Up to ${MAX_PINNED} posts can be pinned. Unpin one first.`);
      const { error } = await supabaseAdmin
        .from("club_posts")
        .update({ pinned_at: new Date().toISOString() })
        .eq("id", post!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "unpin": {
      if (!viewer.isOfficer) return err("Only officers can unpin posts.", 403);
      const { error } = await supabaseAdmin.from("club_posts").update({ pinned_at: null }).eq("id", post!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "approve": {
      if (!viewer.isOfficer) return err("Only officers can approve posts.", 403);
      const { error } = await supabaseAdmin
        .from("club_posts")
        .update({ status: "published", created_at: new Date().toISOString() })
        .eq("id", post!.id);
      if (error) return err(error.message, 500);
      if (post!.status === "pending") await notifyClubOfPost(club.id, post!.id, post!.author_id);
      return NextResponse.json({ ok: true });
    }

    case "hide": {
      if (!viewer.isOfficer) return err("Only officers can hide posts.", 403);
      const { error } = await supabaseAdmin
        .from("club_posts")
        .update({ status: "hidden", pinned_at: null, hidden_by: user.id })
        .eq("id", post!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "delete": {
      if (!viewer.isOfficer && post!.author_id !== user.id) return err("You can only delete your own posts.", 403);
      const { error } = await supabaseAdmin.from("club_posts").delete().eq("id", post!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    case "delete_comment": {
      if (!viewer.isOfficer && comment!.author_id !== user.id) {
        return err("You can only delete your own comments.", 403);
      }
      const { error } = await supabaseAdmin.from("club_post_comments").delete().eq("id", comment!.id);
      if (error) return err(error.message, 500);
      return NextResponse.json({ ok: true });
    }

    default:
      return err("Unknown action.");
  }
}
