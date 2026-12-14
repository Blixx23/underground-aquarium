"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Check,
  Clock,
  EyeOff,
  Heart,
  ImagePlus,
  Loader2,
  Lock,
  MessageCircle,
  Pin,
  PinOff,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { prepareImage } from "@/lib/images/prepareImage";
import { timeAgo } from "@/lib/feed";
import Avatar from "@/components/profile/Avatar";
import ReportButton from "@/components/ReportButton";

export type FeedComment = {
  id: string;
  authorId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  createdAt: string;
};

export type FeedPost = {
  id: string;
  authorId: string | null;
  authorName: string;
  authorAvatar: string | null;
  authorUsername: string | null;
  body: string;
  photos: string[];
  visibility: "public" | "members";
  status: "published" | "pending";
  pinned: boolean;
  pinnedAt: string | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  createdAt: string;
  comments: FeedComment[];
};

const CARD = "rounded-2xl border border-ocean-800/60 bg-ocean-900/40";
const MAX_PHOTOS = 6;
const MAX_CHARS = 5000;

async function act(payload: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch("/api/clubs/posts", {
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

export default function ClubFeed({
  clubId,
  clubSlug,
  userId,
  canPost,
  canInteract,
  isOfficer,
  needsApproval,
  posts,
}: {
  clubId: string;
  clubSlug: string;
  userId: string | null;
  canPost: boolean;
  canInteract: boolean;
  isOfficer: boolean;
  needsApproval: boolean;
  posts: FeedPost[];
}) {
  return (
    <div className="space-y-4">
      {canPost && userId && <Composer clubId={clubId} userId={userId} needsApproval={needsApproval} />}
      {posts.length === 0 ? (
        <div className={`${CARD} p-8 text-center text-ocean-400`}>
          Nothing posted yet.{canPost ? " Be the first to say hi." : ""}
        </div>
      ) : (
        posts.map((p) => (
          <PostCard
            key={p.id}
            post={p}
            clubSlug={clubSlug}
            userId={userId}
            canInteract={canInteract}
            isOfficer={isOfficer}
          />
        ))
      )}
    </div>
  );
}

function Composer({ clubId, userId, needsApproval }: { clubId: string; userId: string; needsApproval: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState("");
  const [drafts, setDrafts] = useState<{ file: File; preview: string }[]>([]);
  const [membersOnly, setMembersOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canSend = !busy && (body.trim().length > 0 || drafts.length > 0) && body.length <= MAX_CHARS;

  function addFiles(list: FileList | null) {
    if (!list) return;
    const room = MAX_PHOTOS - drafts.length;
    const next = Array.from(list)
      .slice(0, room)
      .map((file) => ({ file, preview: URL.createObjectURL(file) }));
    setDrafts((d) => [...d, ...next]);
    if (fileRef.current) fileRef.current.value = "";
  }

  function removeDraft(i: number) {
    setDrafts((d) => {
      URL.revokeObjectURL(d[i].preview);
      return d.filter((_, j) => j !== i);
    });
  }

  async function send() {
    if (!canSend) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const urls: string[] = [];
      for (const d of drafts) {
        const file = await prepareImage(d.file);
        // Same bucket and folder rule as the main feed: the member's own folder.
        const path = `${userId}/club-${clubId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error: upErr } = await supabase.storage.from("feed-photos").upload(path, file);
        if (upErr) throw new Error(upErr.message);
        urls.push(supabase.storage.from("feed-photos").getPublicUrl(path).data.publicUrl);
      }
      const problem = await act({
        action: "create",
        clubId,
        body,
        photos: urls,
        visibility: membersOnly ? "members" : "public",
      });
      if (problem) throw new Error(problem);
      drafts.forEach((d) => URL.revokeObjectURL(d.preview));
      setBody("");
      setDrafts([]);
      setMembersOnly(false);
      if (needsApproval) setNotice("Posted. An officer will look it over before everyone sees it.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${CARD} p-4`}>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Share an update with the club"
        rows={3}
        maxLength={MAX_CHARS}
        className="w-full resize-y rounded-xl border border-ocean-800/60 bg-ocean-950/60 px-3 py-2 text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none"
      />
      {drafts.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {drafts.map((d, i) => (
            <div key={d.preview} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={d.preview} alt="" className="aspect-square w-full rounded-lg object-cover" />
              <button
                type="button"
                onClick={() => removeDraft(i)}
                className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                aria-label="Remove photo"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={drafts.length >= MAX_PHOTOS || busy}
          className="inline-flex items-center gap-1.5 text-sm text-ocean-300 hover:text-white disabled:opacity-40"
        >
          <ImagePlus className="h-4 w-4" /> Photos
        </button>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-ocean-300">
          <input
            type="checkbox"
            checked={membersOnly}
            onChange={(e) => setMembersOnly(e.target.checked)}
            className="accent-emerald-500"
          />
          <Lock className="h-3.5 w-3.5" /> Members only
        </label>
        <button
          type="button"
          onClick={send}
          disabled={!canSend}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-40"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Post
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-coral-400">{error}</p>}
      {notice && <p className="mt-2 text-sm text-emerald-300">{notice}</p>}
    </div>
  );
}

function PostCard({
  post,
  clubSlug,
  userId,
  canInteract,
  isOfficer,
}: {
  post: FeedPost;
  clubSlug: string;
  userId: string | null;
  canInteract: boolean;
  isOfficer: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [liked, setLiked] = useState(post.likedByMe);
  const [likes, setLikes] = useState(post.likeCount);
  const [showComments, setShowComments] = useState(post.comments.length > 0 && post.comments.length <= 3);
  const [comment, setComment] = useState("");
  const mine = !!userId && post.authorId === userId;
  const pending = post.status === "pending";

  async function run(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action);
    setError(null);
    const problem = await act({ action, postId: post.id, ...extra });
    setBusy(null);
    if (problem) {
      setError(problem);
      return false;
    }
    router.refresh();
    return true;
  }

  async function toggleLike() {
    if (!canInteract || pending) return;
    const next = !liked;
    setLiked(next);
    setLikes((n) => n + (next ? 1 : -1));
    const problem = await act({ action: next ? "like" : "unlike", postId: post.id });
    if (problem) {
      setLiked(!next);
      setLikes((n) => n + (next ? -1 : 1));
      setError(problem);
    }
  }

  async function sendComment() {
    if (!comment.trim()) return;
    if (await run("comment", { body: comment })) setComment("");
  }

  async function deleteComment(id: string) {
    setBusy(`c-${id}`);
    const problem = await act({ action: "delete_comment", commentId: id });
    setBusy(null);
    if (problem) setError(problem);
    else router.refresh();
  }

  return (
    <article className={`${CARD} p-4 ${pending ? "border-amber-500/40" : ""}`}>
      {pending && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          <Clock className="h-4 w-4" />
          {isOfficer ? "Waiting for your OK. Only officers can see this." : "Waiting for an officer to OK it."}
          {isOfficer && (
            <button
              type="button"
              onClick={() => run("approve")}
              disabled={!!busy}
              className="ml-auto inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Check className="h-4 w-4" /> Approve
            </button>
          )}
        </div>
      )}

      <header className="flex items-start gap-3">
        <Avatar name={post.authorName} src={post.authorAvatar} size={40} />
        <div className="min-w-0 flex-1">
          {post.authorUsername ? (
            <Link href={`/u/${post.authorUsername}`} className="font-medium text-white hover:underline">
              {post.authorName}
            </Link>
          ) : (
            <span className="font-medium text-white">{post.authorName}</span>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs text-ocean-400">
            <span>{timeAgo(post.createdAt)}</span>
            {post.visibility === "members" && (
              <span className="inline-flex items-center gap-1">
                <Lock className="h-3 w-3" /> Members only
              </span>
            )}
            {post.pinned && (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Pin className="h-3 w-3" /> Pinned
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isOfficer && !pending && (
            <button
              type="button"
              onClick={() => run(post.pinned ? "unpin" : "pin")}
              disabled={!!busy}
              title={post.pinned ? "Unpin" : "Pin to the top"}
              className="rounded-lg p-1.5 text-ocean-400 hover:bg-ocean-800 hover:text-white disabled:opacity-50"
            >
              {post.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            </button>
          )}
          {isOfficer && !mine && (
            <button
              type="button"
              onClick={() => run("hide")}
              disabled={!!busy}
              title="Hide this post"
              className="rounded-lg p-1.5 text-ocean-400 hover:bg-ocean-800 hover:text-white disabled:opacity-50"
            >
              <EyeOff className="h-4 w-4" />
            </button>
          )}
          {(mine || isOfficer) && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete this post? This can't be undone.")) run("delete");
              }}
              disabled={!!busy}
              title="Delete"
              className="rounded-lg p-1.5 text-ocean-400 hover:bg-ocean-800 hover:text-coral-400 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {post.body && <p className="mt-3 whitespace-pre-line break-words text-ocean-100">{post.body}</p>}

      {post.photos.length > 0 && (
        <div className={`mt-3 grid gap-2 ${post.photos.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {post.photos.map((src) => (
            <a key={src} href={src} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt=""
                loading="lazy"
                className={`w-full rounded-xl object-cover ${post.photos.length === 1 ? "max-h-[480px]" : "aspect-square"}`}
              />
            </a>
          ))}
        </div>
      )}

      {!pending && (
        <div className="mt-3 flex items-center gap-4 border-t border-ocean-800/60 pt-3 text-sm">
          <button
            type="button"
            onClick={toggleLike}
            disabled={!canInteract}
            className={`inline-flex items-center gap-1.5 ${liked ? "text-coral-400" : "text-ocean-400 hover:text-white"} disabled:cursor-default`}
          >
            <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} /> {likes > 0 ? likes : ""} Like
          </button>
          <button
            type="button"
            onClick={() => setShowComments((s) => !s)}
            className="inline-flex items-center gap-1.5 text-ocean-400 hover:text-white"
          >
            <MessageCircle className="h-4 w-4" /> {post.commentCount > 0 ? post.commentCount : ""} Comment
          </button>
          {!mine && userId && (
            <ReportButton
              targetType="club_post"
              targetId={post.id}
              targetLabel={post.body.slice(0, 80) || "Club post"}
              targetUrl={`/c/${clubSlug}`}
              className="ml-auto"
            />
          )}
        </div>
      )}

      {showComments && !pending && (
        <div className="mt-3 space-y-3">
          {post.comments.map((c) => (
            <div key={c.id} className="flex items-start gap-2">
              <Avatar name={c.authorName} src={c.authorAvatar} size={28} />
              <div className="min-w-0 flex-1 rounded-xl bg-ocean-950/60 px-3 py-2">
                <div className="flex items-center gap-2 text-xs text-ocean-400">
                  <span className="font-medium text-ocean-100">{c.authorName}</span>
                  <span>{timeAgo(c.createdAt)}</span>
                  {(isOfficer || (userId && c.authorId === userId)) && (
                    <button
                      type="button"
                      onClick={() => deleteComment(c.id)}
                      disabled={busy === `c-${c.id}`}
                      className="ml-auto text-ocean-500 hover:text-coral-400"
                      aria-label="Delete comment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="whitespace-pre-line break-words text-sm text-ocean-100">{c.body}</p>
              </div>
            </div>
          ))}
          {canInteract && (
            <div className="flex items-center gap-2">
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendComment();
                  }
                }}
                maxLength={2000}
                placeholder="Write a comment"
                className="flex-1 rounded-xl border border-ocean-800/60 bg-ocean-950/60 px-3 py-2 text-sm text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={sendComment}
                disabled={!comment.trim() || busy === "comment"}
                className="rounded-xl bg-emerald-600 px-3 py-2 text-sm text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                {busy === "comment" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
              </button>
            </div>
          )}
        </div>
      )}

      {error && <p className="mt-2 text-sm text-coral-400">{error}</p>}
    </article>
  );
}
