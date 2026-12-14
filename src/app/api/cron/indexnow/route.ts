import { NextResponse } from "next/server";
import sitemap from "@/app/sitemap";
import { submitToIndexNow } from "@/lib/seo/indexnow";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Every page gets sent once after launch, so Bing rechecks the new search
// titles and descriptions (Dec 2026). After this date only changed pages go.
const SEND_EVERYTHING_UNTIL = new Date("2026-12-16T00:00:00Z");

// The cron runs every 2 hours; a little overlap so nothing slips between runs.
const WINDOW_MS = 2.5 * 60 * 60 * 1000;

/**
 * Tells Bing about new and updated pages: new classifieds, shops, forum
 * threads, guides and anything else in the sitemap with a fresh date.
 * Uses the sitemap itself, so whatever we list for Google, Bing hears about too.
 */
export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Preview deployments must never tell Bing about anything.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    return NextResponse.json({ skipped: "not production" });
  }

  const entries = await sitemap();
  const now = Date.now();
  const everything = now < SEND_EVERYTHING_UNTIL.getTime();
  const urls = entries
    .filter((e) => everything || (e.lastModified && now - new Date(e.lastModified).getTime() <= WINDOW_MS))
    .map((e) => e.url);

  if (urls.length === 0) return NextResponse.json({ sent: 0 });
  try {
    const statuses = await submitToIndexNow(urls);
    // 200 and 202 both mean Bing took them.
    const ok = statuses.every((s) => s === 200 || s === 202);
    return NextResponse.json({ sent: urls.length, everything, statuses }, { status: ok ? 200 : 502 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
