import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pushDirect } from "@/lib/push/send";

/** The official Underground Aquarium account (site_settings.official_user_id). */
export async function officialUserId(): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("site_settings")
    .select("value")
    .eq("key", "official_user_id")
    .maybeSingle();
  const v = (data?.value as string | null) ?? null;
  return v && /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}

/**
 * Sends a direct message to a member from the official account, whichever
 * admin pressed the button, so moderation always speaks as the site and
 * replies land in one shared inbox. Uses the same one-conversation-per-pair
 * threads as member messages. Returns the thread id, or null if it couldn't send.
 */
export async function messageFromOfficial(toUserId: string, body: string): Promise<string | null> {
  const official = await officialUserId();
  if (!official || official === toUserId || !body.trim()) return null;

  const findPair = async () => {
    const { data } = await supabaseAdmin
      .from("listing_threads")
      .select("id")
      .is("listing_id", null)
      .or(
        `and(buyer_id.eq.${official},seller_id.eq.${toUserId}),and(buyer_id.eq.${toUserId},seller_id.eq.${official})`
      )
      .maybeSingle();
    return (data?.id as string | undefined) ?? null;
  };

  let threadId = await findPair();
  if (!threadId) {
    const { data: created, error } = await supabaseAdmin
      .from("listing_threads")
      .insert({ listing_id: null, buyer_id: official, seller_id: toUserId })
      .select("id")
      .single();
    if (error) {
      // Made at the same moment elsewhere: use that one.
      threadId = error.code === "23505" ? await findPair() : null;
    } else {
      threadId = created.id as string;
    }
  }
  if (!threadId) return null;

  const { error: msgErr } = await supabaseAdmin
    .from("listing_messages")
    .insert({ thread_id: threadId, sender_id: official, body: body.trim() });
  if (msgErr) return null;

  // The official side has read its own message.
  const { data: thread } = await supabaseAdmin
    .from("listing_threads")
    .select("buyer_id")
    .eq("id", threadId)
    .maybeSingle();
  const now = new Date().toISOString();
  await supabaseAdmin
    .from("listing_threads")
    .update(thread?.buyer_id === official ? { buyer_last_read_at: now } : { seller_last_read_at: now })
    .eq("id", threadId);

  try {
    const preview = body.replace(/\s+/g, " ").trim();
    await pushDirect(toUserId, {
      title: "Underground Aquarium",
      body: preview.length > 180 ? `${preview.slice(0, 179)}…` : preview,
      link: `/messages/${threadId}`,
      type: "message",
    });
  } catch {
    // The message is in their inbox either way.
  }
  return threadId;
}
