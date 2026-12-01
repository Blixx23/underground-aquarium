import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Extra rules for the Teen Lounge. Posts there can't carry ways to reach
 * someone off the site (phone, email, links, social handles, meetups), and
 * every new post pings the admins so a person sees it the same day.
 */
const BLOCKS: { re: RegExp; why: string }[] = [
  { re: /[\w.+-]+@[\w-]+\.[\w.]+/i, why: "email addresses" },
  { re: /(\+?\d[\s().-]*){7,}/, why: "phone numbers" },
  { re: /\bhttps?:\/\/|\bwww\.|\b[\w-]+\.(com|net|org|io|gg|me|app|co|us|tv|xyz|ly)\b/i, why: "links" },
  {
    re: /\b(snap ?chat|snap|insta(gram)?|discord|tik ?tok|whats ?app|telegram|kik|facebook|messenger|twitter|roblox|xbox live|psn|wechat|signal app)\b/i,
    why: "other apps or social accounts",
  },
  { re: /\b(add me|dm me|text me|call me|my number|phone number|hmu)\b/i, why: "asking to talk somewhere else" },
  { re: /\b(my address|home address|where do you live|what school|which school|meet ?up|hang out|come over)\b/i, why: "meeting up or where you live" },
];

/** Null when the text is fine; otherwise a friendly reason to show the poster. */
export function teenLoungeProblem(text: string): string | null {
  const hit = BLOCKS.find((b) => b.re.test(text));
  if (!hit) return null;
  return `To keep the Teen Lounge safe, posts can't include ${hit.why}. Talk fish here, and keep personal stuff private.`;
}

/** Tell every admin about a new Teen Lounge post. Best effort; never blocks the post. */
export async function pingAdminsAboutTeenPost(title: string, link: string, authorId: string): Promise<void> {
  try {
    const { data: admins } = await supabaseAdmin.from("profiles").select("id").eq("is_admin", true);
    const rows = (admins ?? [])
      .map((a) => a.id as string)
      .filter((id) => id !== authorId)
      .map((user_id) => ({
        user_id,
        type: "moderation",
        title: "New Teen Lounge post",
        body: title.slice(0, 140),
        link,
      }));
    if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
  } catch {
    // swallow: oversight is best effort
  }
}
