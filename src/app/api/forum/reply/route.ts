import { NextResponse } from "next/server";
import { isTeen } from "@/lib/age/server";
import { teenLoungeProblem, pingAdminsAboutTeenPost } from "@/lib/forum/teenSafety";
import { TEEN_READ_ONLY, TEEN_LOUNGE } from "@/lib/age/rules";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { awardBubbles } from "@/lib/awardBubbles";
import { checkPostMilestones } from "@/lib/bubbleMilestones";
import { MAX_REPLY, tooLongMessage } from "@/lib/forum/limits";
import { notifyMentions } from "@/lib/mentions.server";
import { limit } from "@/lib/rateLimit";

export async function POST(req: Request) {
  let body: { thread_id?: string; parent_id?: string | null; body?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const threadId = body.thread_id;
  const parentId = body.parent_id ?? null;
  const text = (body.body ?? "").trim();
  if (!threadId || !text) {
    return NextResponse.json(
      { error: "A thread and a message are required." },
      { status: 400 }
    );
  }
  // Say so instead of quietly cutting the end off.
  if (text.length > MAX_REPLY) {
    return NextResponse.json(
      { error: tooLongMessage("Your reply", text.length, MAX_REPLY) },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Generous limit on repeats: stops scripts and spam, never a real member.
  {
    const limited = await limit("forumPost", req, user?.id);
    if (limited) return limited;
  }
  if (!user) {
    return NextResponse.json({ error: "Sign in to reply." }, { status: 401 });
  }

  const { data: thread } = await supabase
    .from("forum_threads")
    .select("id, slug, title, is_locked, author_id, category_id")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread) {
    return NextResponse.json({ error: "Thread not found." }, { status: 404 });
  }
  if (thread.is_locked) {
    return NextResponse.json({ error: "This thread is locked." }, { status: 403 });
  }
  // Under 18: Forums are read-only except the Teen Lounge (see lib/age/rules.ts).
  const { data: replyCat } = await supabase.from("forum_categories").select("slug").eq("id", thread.category_id).maybeSingle();
  const inTeenLounge = replyCat?.slug === TEEN_LOUNGE;
  if (!inTeenLounge && (await isTeen(user.id))) {
    return NextResponse.json({ error: TEEN_READ_ONLY }, { status: 403 });
  }
  // Teen Lounge: no contact details, links or meetups (lib/forum/teenSafety.ts).
  if (inTeenLounge) {
    const problem = teenLoungeProblem(text);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }

  // Who gets the "new reply" notification: the parent comment's author for a
  // nested reply, otherwise the thread's author.
  let recipient = thread.author_id as string | null;
  if (parentId) {
    const { data: parent } = await supabase
      .from("forum_posts")
      .select("author_id, thread_id")
      .eq("id", parentId)
      .maybeSingle();
    if (!parent || parent.thread_id !== threadId) {
      return NextResponse.json({ error: "Bad parent." }, { status: 400 });
    }
    recipient = parent.author_id as string | null;
  }

  const { data: inserted, error } = await supabase
    .from("forum_posts")
    .insert({
      thread_id: threadId,
      author_id: user.id,
      body: text,
      is_op: false,
      parent_id: parentId,
    })
    .select("id")
    .single();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Best-effort reply notification (never to yourself).
  if (recipient && recipient !== user.id) {
    try {
      const { data: cat } = await supabaseAdmin
        .from("forum_categories")
        .select("slug")
        .eq("id", thread.category_id)
        .maybeSingle();
      // Straight to the new comment, not just the top of the thread.
      const anchor = inserted?.id ? `#post-${inserted.id}` : "";
      const link = cat?.slug
        ? `/forums/${cat.slug}/${thread.slug}${anchor}`
        : "/notifications";
      await supabaseAdmin.from("notifications").insert({
        user_id: recipient,
        type: "forum",
        title: "New reply",
        body: thread.title
          ? `New reply on “${thread.title}.”`
          : "You have a new reply.",
        link,
      });
    } catch {
      // ignore
    }
  }

  // Anyone @tagged in the reply. Only in public categories, since a tagged
  // member who can't open the Shop Owners Lounge would hit a dead end.
  {
    const { data: cat } = await supabaseAdmin
      .from("forum_categories")
      .select("slug, is_public")
      .eq("id", thread.category_id)
      .maybeSingle();
    if (cat?.slug && cat.is_public && inserted?.id) {
      await notifyMentions({
        authorId: user.id,
        text,
        link: `/forums/${cat.slug}/${thread.slug}#post-${inserted.id}`,
        where: thread.title ? `a reply on “${thread.title}”` : "a forum reply",
        skip: [recipient],
      });
    }
  }

  await awardBubbles(user.id, "first_post");
  await checkPostMilestones(user.id);

  if (inTeenLounge) {
    await pingAdminsAboutTeenPost(`Reply on "${thread.title ?? "a thread"}": ${text}`, `/forums/${TEEN_LOUNGE}/${thread.slug}`, user.id);
  }

  return NextResponse.json({ ok: true });
}
