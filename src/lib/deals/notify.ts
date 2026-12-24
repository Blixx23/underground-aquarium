import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Bell notice about a deal. Push and email follow from the row, by the member's own settings. Never blocks the action. */
export async function notifyDeal(
  userId: string,
  title: string,
  body: string,
  deal: { id: string; thread_id: string | null },
  link?: string
): Promise<void> {
  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id: userId,
    type: "deal",
    title,
    body,
    link: link ?? (deal.thread_id ? `/messages/${deal.thread_id}` : "/messages"),
    data: { deal_id: deal.id },
  });
  if (error) console.error("[deals] notify", error.message);
}

export async function memberName(userId: string): Promise<string> {
  const { data } = await supabaseAdmin.from("profiles").select("username, full_name").eq("id", userId).maybeSingle();
  return (data?.username as string | null) || (data?.full_name as string | null)?.trim() || "A member";
}
